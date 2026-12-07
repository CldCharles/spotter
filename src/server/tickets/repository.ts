import type { Db } from '../database.js';
import {
  DAILY_TICKET_LIMIT, EXPORT_LIMIT, isIrrelevant, priority, triageSchema,
  type Decision, type MyTicket, type ReviewTicket, type SpecExport, type TicketExport, type TicketInput, type TicketKind, type TicketStatus, type Triage,
} from '../../shared/tickets.js';

// Bug reports and ideas. A user only ever reaches their own tickets; the review queue and the
// triage commands are for the owner (checked by the routes and by the SSH gate).
// The text of a ticket is never logged.

interface Row {
  id: string;
  user_id: number;
  kind: TicketKind;
  text: string;
  context: string;
  created_at: string;
  status: TicketStatus;
  triage: string | null;
  decision_note: string | null;
  decided_at: string | null;
  spec: string | null;
  build_branch: string | null;
  build_pr: string | null;
}

export type CreateResult = 'created' | 'exists' | 'limit' | 'conflict';
export type DecideResult = 'decided' | 'not_found' | 'not_allowed';

/** Statuses each decision applies to: a decided ticket goes back through « retriage ». */
const ALLOWED_FROM: Record<Decision['action'], readonly TicketStatus[]> = {
  accept: ['new', 'triaged'],
  reject: ['new', 'triaged'],
  duplicate: ['new', 'triaged'],
  done: ['accepted', 'building'],
  retriage: ['triaged', 'accepted', 'building', 'rejected', 'done'],
  build: ['accepted'],
};

/** Refused triage batch: nothing was written. */
export class TriageError extends Error {}

const toMine = (row: Row): MyTicket => ({ id: row.id, kind: row.kind, text: row.text, createdAt: row.created_at, status: row.status, note: row.decision_note });

function toReview(row: Row & { username: string }): ReviewTicket {
  // A triage saved under an older schema is shown as untriaged rather than breaking the queue.
  const parsed = row.triage ? triageSchema.safeParse(JSON.parse(row.triage)) : null;
  const triage = parsed?.success ? parsed.data : null;
  return {
    ...toMine(row),
    author: row.username,
    context: JSON.parse(row.context),
    triage,
    decidedAt: row.decided_at,
    priority: triage ? priority(triage) : null,
    irrelevant: triage ? isIrrelevant(triage) : false,
    spec: row.spec,
    build: row.build_branch && row.build_pr ? { branch: row.build_branch, pr: row.build_pr } : null,
  };
}

export function createTicketRepository(db: Db, now = () => new Date()) {
  const find = (id: string) => db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as Row | undefined;

  return {
    /** Idempotent: sending the same ticket twice (weak signal, retry) keeps one. */
    create(userId: number, id: string, input: TicketInput): CreateResult {
      return db.transaction((): CreateResult => {
        const existing = find(id);
        if (existing) return existing.user_id === userId ? 'exists' : 'conflict';
        const since = new Date(now().getTime() - 24 * 60 * 60 * 1000).toISOString();
        const { count } = db.prepare('SELECT count(*) AS count FROM tickets WHERE user_id = ? AND created_at > ?').get(userId, since) as { count: number };
        if (count >= DAILY_TICKET_LIMIT) return 'limit';
        db.prepare('INSERT INTO tickets (id, user_id, kind, text, context, created_at, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(id, userId, input.kind, input.text, JSON.stringify(input.context), now().toISOString(), 'new');
        return 'created';
      })();
    },

    mine(userId: number): MyTicket[] {
      return (db.prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY created_at DESC').all(userId) as Row[]).map(toMine);
    },

    /** Owner only: every ticket, with its author and triage. */
    review(): ReviewTicket[] {
      const rows = db.prepare('SELECT tickets.*, users.username FROM tickets JOIN users ON users.id = tickets.user_id ORDER BY tickets.created_at').all() as (Row & { username: string })[];
      return rows.map(toReview);
    },

    /** Owner only. The ticket (and the original of a duplicate) must exist and be in a status the decision applies to. */
    decide(id: string, decision: Decision): DecideResult {
      const ticket = find(id);
      if (!ticket) return 'not_found';
      if (!ALLOWED_FROM[decision.action].includes(ticket.status)) return 'not_allowed';
      const decidedAt = now().toISOString();
      const set = (status: TicketStatus, note: string | null) =>
        db.prepare('UPDATE tickets SET status = ?, decision_note = ?, decided_at = ? WHERE id = ?').run(status, note, decidedAt, id);

      switch (decision.action) {
        case 'accept': set('accepted', decision.note || null); break;
        case 'reject': set('rejected', decision.note || null); break;
        case 'done': set('done', ticket.decision_note); break;
        case 'duplicate':
          if (decision.of === id || !find(decision.of)) return 'not_found';
          set('rejected', 'Déjà signalé : la demande d’origine est suivie.');
          break;
        case 'build':
          db.prepare("UPDATE tickets SET status = 'building', spec = ?, decided_at = ? WHERE id = ?").run(decision.spec, decidedAt, id);
          break;
        case 'retriage':
          db.prepare(`UPDATE tickets SET status = 'new', triage = NULL, decision_note = NULL, decided_at = NULL,
            spec = NULL, build_branch = NULL, build_pr = NULL WHERE id = ?`).run(id);
          break;
      }
      return 'decided';
    },

    /** Read only: new tickets for a triage run, and the open ones to spot duplicates. */
    exportNew(): TicketExport {
      const rows = db.prepare("SELECT * FROM tickets WHERE status = 'new' ORDER BY created_at LIMIT ?").all(EXPORT_LIMIT) as Row[];
      const open = db.prepare("SELECT id, triage FROM tickets WHERE status IN ('triaged', 'accepted', 'building') AND triage IS NOT NULL ORDER BY created_at").all() as Pick<Row, 'id' | 'triage'>[];
      return {
        tickets: rows.map(row => ({ id: row.id, kind: row.kind, text: row.text, context: JSON.parse(row.context), createdAt: row.created_at })),
        open: open.map(row => ({ id: row.id, summary: (JSON.parse(row.triage!) as Triage).summary })),
      };
    },

    /** Read only, for the build task: validated specifications not built yet, oldest first. */
    exportSpecs(): SpecExport {
      const rows = db.prepare("SELECT id, spec FROM tickets WHERE status = 'building' AND build_branch IS NULL ORDER BY decided_at").all() as Pick<Row, 'id' | 'spec'>[];
      return { specs: rows.map(row => ({ id: row.id, spec: row.spec ?? '' })) };
    },

    /** The build task reports its branch and pull request, once per ticket being built. */
    markBuilt(id: string, branch: string, pr: string) {
      const result = db.prepare("UPDATE tickets SET build_branch = ?, build_pr = ? WHERE id = ? AND status = 'building' AND build_branch IS NULL").run(branch, pr, id);
      if (result.changes === 0) throw new TriageError(`Ticket inconnu, pas en construction ou déjà construit : ${id}`);
    },

    /**
     * Attaches triages to new tickets, all or nothing. Only tickets still `new` can be
     * triaged: an unknown or already triaged ticket refuses the whole batch.
     */
    applyTriage(items: { id: string; triage: Triage }[]): number {
      return db.transaction(() => {
        const ids = new Set<string>();
        for (const { id, triage } of items) {
          if (ids.has(id)) throw new TriageError(`Ticket en double dans le lot : ${id}`);
          ids.add(id);
          if (find(id)?.status !== 'new') throw new TriageError(`Ticket inconnu ou déjà trié : ${id}`);
          if (triage.duplicateOf !== null && (triage.duplicateOf === id || !find(triage.duplicateOf))) {
            throw new TriageError(`Doublon d’un ticket inconnu : ${id}`);
          }
          db.prepare("UPDATE tickets SET status = 'triaged', triage = ? WHERE id = ? AND status = 'new'").run(JSON.stringify(triage), id);
        }
        return items.length;
      })();
    },
  };
}

export type TicketRepository = ReturnType<typeof createTicketRepository>;
