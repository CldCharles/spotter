import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stderr, stdin } from 'node:process';
import { hashPassword } from '../auth/password.js';

// Chooses the preproduction account: asks a username and a password (hidden), prints
// { username, password_hash } as JSON on the standard output. Run by deploy/preview/owner.sh
// with the reviewed production code, never with a branch's code. Questions go to stderr.

if (!stdin.isTTY) throw new Error('Lancer cette commande dans un terminal interactif.');

let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) stderr.write(chunk);
    callback();
  },
});
const reader = createInterface({ input: stdin, output, terminal: true });
reader.on('SIGINT', () => { reader.close(); process.exit(130); });

async function askHidden(question: string) {
  stderr.write(question);
  muted = true;
  const answer = await reader.question('');
  muted = false;
  stderr.write('\n');
  return answer;
}

try {
  const username = (await reader.question('Identifiant de préproduction : ')).trim();
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(username)) throw new Error('Identifiant : 3 à 32 lettres sans accent, chiffres, points, tirets.');
  stderr.write('Choisis un mot de passe propre à la préproduction (pas celui de la production).\n');
  const password = await askHidden('Mot de passe (12 caractères minimum) : ');
  if (password.length < 12) throw new Error('Au moins 12 caractères.');
  if (password !== await askHidden('Confirmer le mot de passe : ')) throw new Error('Les mots de passe ne correspondent pas.');
  process.stdout.write(`${JSON.stringify({ username, password_hash: await hashPassword(password) })}\n`);
} finally {
  reader.close();
}
