import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';
import { loadConfig } from '../config.js';
import { openDatabase } from '../database.js';
import { createAuthService } from './service.js';

// Creates or replaces the single account. Interactive terminal only: the password is typed
// with echo turned off and never appears in the shell history or the process list.

if (!stdin.isTTY || !stdout.isTTY) throw new Error('Lancer cette commande dans un terminal interactif.');

let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) stdout.write(chunk);
    callback();
  },
});
const reader = createInterface({ input: stdin, output, terminal: true });
reader.on('SIGINT', () => { reader.close(); process.exit(130); });

async function askHidden(question: string) {
  stdout.write(question);
  muted = true;
  const answer = await reader.question('');
  muted = false;
  stdout.write('\n');
  return answer;
}

const db = openDatabase(loadConfig().databasePath);
const auth = createAuthService(db);
try {
  if (auth.hasUser()) console.log('Un compte existe déjà : il sera remplacé et tous les appareils seront déconnectés.');
  const username = (await reader.question('Identifiant : ')).trim();
  if (!username) throw new Error('Identifiant vide.');
  const password = await askHidden('Mot de passe (12 caractères minimum) : ');
  if (password !== await askHidden('Confirmer le mot de passe : ')) throw new Error('Les mots de passe ne correspondent pas.');
  await auth.setUser(username, password);
  console.log('Compte enregistré.');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Création impossible.');
  process.exitCode = 1;
} finally {
  reader.close();
  db.close();
}
