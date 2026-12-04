import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';
import { loadConfig } from '../config.js';
import { openDatabase } from '../database.js';
import { createAuthService } from './service.js';

// Creates the owner account, or replaces its credentials. Interactive terminal only: the password is typed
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
const auth = createAuthService(db, { maxUsers: loadConfig().maxUsers });
try {
  if (auth.hasOwner()) console.log('Le compte propriétaire existe déjà : ses identifiants seront remplacés et ses appareils déconnectés.');
  const username = (await reader.question('Identifiant : ')).trim();
  if (!username) throw new Error('Identifiant vide.');
  const password = await askHidden('Mot de passe (12 caractères minimum) : ');
  if (password !== await askHidden('Confirmer le mot de passe : ')) throw new Error('Les mots de passe ne correspondent pas.');
  await auth.setOwner(username, password);
  console.log('Compte enregistré.');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Création impossible.');
  process.exitCode = 1;
} finally {
  reader.close();
  db.close();
}
