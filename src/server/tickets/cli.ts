import { openCurrentDatabase } from '../database.js';
import { createTicketRepository } from './repository.js';
import { MAX_INPUT_BYTES, READ_ONLY_COMMANDS, runTicketCommand, TICKET_COMMANDS, type TicketCommand } from './commands.js';

// Usage: node dist/server/tickets/cli.js <export|apply|specs|built> <database path>
// Run by deploy/tickets-gate.sh (export, apply) and deploy/build-gate.sh (specs, built), the
// only commands the locked SSH keys can start. `export` and `specs` open the database read
// only; no command creates nor migrates it.

const [command, databasePath] = process.argv.slice(2);
if (!TICKET_COMMANDS.includes(command as TicketCommand) || !databasePath) {
  console.error('Usage : cli.js <export|apply|specs|built> <chemin de la base>');
  process.exit(2);
}

async function readInput() {
  if (READ_ONLY_COMMANDS.includes(command as TicketCommand)) return '';
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > MAX_INPUT_BYTES) break; // refused by runTicketCommand
  }
  return input;
}

// The input is read before the database is opened: a slow connection never holds a lock.
const input = await readInput();
try {
  const db = openCurrentDatabase(databasePath, { readonly: READ_ONLY_COMMANDS.includes(command as TicketCommand) });
  try {
    const { code, output } = runTicketCommand(createTicketRepository(db), command as TicketCommand, input);
    (code === 0 ? process.stdout : process.stderr).write(`${output}\n`);
    process.exitCode = code;
  } finally {
    db.close();
  }
} catch (error) {
  process.stderr.write(`${JSON.stringify({ error: error instanceof Error ? error.message : 'Base inaccessible.' })}\n`);
  process.exitCode = 1;
}
