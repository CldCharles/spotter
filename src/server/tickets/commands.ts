import { ZodError } from 'zod';
import { triageBatchSchema } from '../../shared/tickets.js';
import { TriageError, type TicketRepository } from './repository.js';

// The two commands a triage run may use, and nothing else (see deploy/tickets-gate.sh):
// - export: read only, the new tickets as JSON;
// - apply: triages read as JSON, validated, written to new tickets only, all or nothing.

export const TICKET_COMMANDS = ['export', 'apply'] as const;
export type TicketCommand = (typeof TICKET_COMMANDS)[number];

/** Largest accepted input for `apply` (30 triages fit easily). */
export const MAX_INPUT_BYTES = 256 * 1024;

export interface CommandResult {
  code: 0 | 1;
  output: string;
}

export function runTicketCommand(tickets: TicketRepository, command: TicketCommand, input = ''): CommandResult {
  if (command === 'export') return { code: 0, output: JSON.stringify(tickets.exportNew(), null, 2) };

  try {
    if (Buffer.byteLength(input) > MAX_INPUT_BYTES) throw new TriageError('Entrée trop longue.');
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
