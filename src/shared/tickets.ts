import { z } from 'zod';

// Bug reports and ideas sent from the app (docs/feedback-system.md).
//
// A ticket goes: new → triaged (an AI triage is attached) → accepted / rejected → done.
// The AI only classifies and scores; the priority is computed here, and every decision
// is the owner's.

export const TICKET_KINDS = ['bug', 'idea'] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];

export const TICKET_STATUSES = ['new', 'triaged', 'accepted', 'rejected', 'done'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Tickets a user can send per 24 hours. */
export const DAILY_TICKET_LIMIT = 10;
/** Tickets handed to one triage run. */
export const EXPORT_LIMIT = 30;

/** Attached automatically and shown to the user before sending. */
export const ticketContextSchema = z.object({
  screen: z.string().max(100),
  version: z.string().max(40),
  device: z.string().max(200),
}).strict();

export const ticketInputSchema = z.object({
  kind: z.enum(TICKET_KINDS),
  text: z.string().trim().min(10).max(2000),
  context: ticketContextSchema,
}).strict();

export const ticketIdSchema = z.uuid();

/** What the AI triage returns for one ticket. Strict: an unknown field is refused. */
export const triageSchema = z.object({
  category: z.enum(['bug', 'improvement', 'feature', 'question', 'off_topic']),
  summary: z.string().trim().min(1).max(300),
  duplicateOf: ticketIdSchema.nullable(),
  relevance: z.int().min(1).max(5),
  feasibility: z.enum(['easy', 'medium', 'hard']),
  effort: z.enum(['S', 'M', 'L']),
  impact: z.int().min(1).max(5),
  rationale: z.string().trim().min(1).max(1000),
  rejectReason: z.string().trim().max(500).nullable(),
}).strict();

/** Input of the `apply` command: one triage per ticket. */
export const triageBatchSchema = z.array(z.object({ id: ticketIdSchema, triage: triageSchema }).strict()).max(EXPORT_LIMIT);

/** The owner's decision on a ticket. */
export const decisionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept'), note: z.string().trim().max(500).optional() }).strict(),
  z.object({ action: z.literal('reject'), note: z.string().trim().max(500).optional() }).strict(),
  z.object({ action: z.literal('duplicate'), of: ticketIdSchema }).strict(),
  z.object({ action: z.literal('retriage') }).strict(),
  z.object({ action: z.literal('done') }).strict(),
]);

export type TicketContext = z.infer<typeof ticketContextSchema>;
export type TicketInput = z.infer<typeof ticketInputSchema>;
export type Triage = z.infer<typeof triageSchema>;
export type Decision = z.infer<typeof decisionSchema>;

/** A ticket as its author sees it: never the AI triage. */
export interface MyTicket {
  id: string;
  kind: TicketKind;
  text: string;
  createdAt: string;
  status: TicketStatus;
  /** The owner's note (why it was not kept, a detail…). */
  note: string | null;
}

/** A ticket in the owner's review queue. */
export interface ReviewTicket extends MyTicket {
  author: string;
  context: TicketContext;
  triage: Triage | null;
  decidedAt: string | null;
  /** Null until triaged. */
  priority: number | null;
  irrelevant: boolean;
}

/** What a triage run receives: new tickets, and open ones to spot duplicates. */
export interface TicketExport {
  tickets: { id: string; kind: TicketKind; text: string; context: TicketContext; createdAt: string }[];
  open: { id: string; summary: string }[];
}

const EFFORT_WEIGHT: Record<Triage['effort'], number> = { S: 1, M: 2, L: 4 };

/** Priority computed by the code, never by the AI: impact × relevance ÷ effort. */
export function priority(triage: Triage) {
  return (triage.impact * triage.relevance) / EFFORT_WEIGHT[triage.effort];
}

/** Off topic, duplicate or barely relevant: set aside (never deleted). */
export function isIrrelevant(triage: Triage) {
  return triage.category === 'off_topic' || triage.duplicateOf !== null || triage.relevance <= 1;
}

/** Review order: highest priority first, bugs before ideas at equal priority, then oldest first. */
export function byPriority(a: ReviewTicket, b: ReviewTicket) {
  return (b.priority ?? -1) - (a.priority ?? -1)
    || Number(b.kind === 'bug') - Number(a.kind === 'bug')
    || a.createdAt.localeCompare(b.createdAt);
}

/** Status as the author reads it. */
export const STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'Reçu',
  triaged: 'En étude',
  accepted: 'Accepté',
  rejected: 'Pas retenu',
  done: 'Livré',
};

export const KIND_LABELS: Record<TicketKind, string> = { bug: 'Bug', idea: 'Idée' };
