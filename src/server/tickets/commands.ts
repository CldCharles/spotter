import { ZodError } from 'zod';
import { builtSchema, triageBatchSchema } from '../../shared/tickets.js';
import { TriageError, type TicketRepository } from './repository.js';

// Commands run beside the server through locked SSH keys, and nothing else:
// - for the triage task (deploy/tickets-gate.sh):
//   - export: read only, the new tickets as JSON;
//   - apply: triages read as JSON, validated, written to new tickets only, all or nothing;
// - for the build task (deploy/build-gate.sh):
//   - specs: read only, the specifications the owner validated, never a user's text;
//   - built: { id, branch, pr } read as JSON, recorded once on a ticket being built.

export const TICKET_COMMANDS = ['export', 'apply', 'specs', 'built'] as const;
/** Commands that only read: the database is opened read only. */
export const READ_ONLY_COMMANDS: readonly TicketCommand[] = ['export', 'specs'];
export type TicketCommand = (typeof TICKET_COMMANDS)[number];

/** Largest accepted input for `apply` (30 triages fit easily). */
export const MAX_INPUT_BYTES = 256 * 1024;

export interface CommandResult {
  code: 0 | 1;
  output: string;
}

export function runTicketCommand(tickets: TicketRepository, command: TicketCommand, input = ''): CommandResult {
  if (command === 'export') return { code: 0, output: JSON.stringify(tickets.exportNew(), null, 2) };
  if (command === 'specs') return { code: 0, output: JSON.stringify(tickets.exportSpecs(), null, 2) };

  try {
    if (Buffer.byteLength(input) > MAX_INPUT_BYTES) throw new TriageError('Entrée trop longue.');
    if (command === 'built') {
      const { id, branch, pr } = builtSchema.parse(JSON.parse(input));
      tickets.markBuilt(id, branch, pr);
      return { code: 0, output: JSON.stringify({ built: id }) };
    }
    const applied = tickets.applyTriage(triageBatchSchema.parse(JSON.parse(input)));
    return { code: 0, output: JSON.stringify({ applied }) };
  } catch (error) {
    return { code: 1, output: JSON.stringify({ error: describe(error) }) };
  }
}

/** Why a batch was refused, without echoing the input back. */
function describe(error: unknown) {
  if (error instanceof ZodError) return `Fiche invalide : ${error.issues.map(issue => `${issue.path.join('.') || '(racine)'} ${issue.code}`).join(', ')}`;
  if (error instanceof SyntaxError) return 'JSON invalide.';
  if (error instanceof TriageError) return error.message;
  return 'Erreur inattendue.';
}
