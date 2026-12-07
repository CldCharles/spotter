import { chmodSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createAuthService } from './auth/service.js';
import { createGoogleClient } from './auth/google.js';
import { loadConfig } from './config.js';
import { openDatabase } from './database.js';
import { createTrainingRepository } from './training/repository.js';
import { createBodyRepository } from './body/repository.js';
import { createExerciseRepository } from './exercises/repository.js';
import { createTicketRepository } from './tickets/repository.js';

const config = loadConfig();
const db = openDatabase(config.databasePath);
const auth = createAuthService(db, { maxUsers: config.maxUsers });
const webDirectory = fileURLToPath(new URL('../web', import.meta.url));

const app = createApp({
  config,
  auth,
  training: createTrainingRepository(db),
  body: createBodyRepository(db),
  exercises: createExerciseRepository(db),
  tickets: createTicketRepository(db),
  google: config.google
    ? createGoogleClient({ ...config.google, redirectUri: `${config.publicOrigin}/api/auth/google/callback` })
    : null,
  webDirectory: config.production && existsSync(webDirectory) ? webDirectory : undefined,
});

if (!auth.hasOwner()) console.warn('Aucun compte : lancer « npm run user:setup » pour en créer un.');

const server = config.socketPath
  ? listenOnSocket(config.socketPath)
  : app.listen(config.port, config.host, () => console.log(`Spotter écoute sur http://${config.host}:${config.port}`));

/** Preproduction: a Unix socket that Caddy (another user) may connect to. */
function listenOnSocket(path: string) {
  rmSync(path, { force: true });
  return app.listen(path, () => {
    chmodSync(path, 0o666);
    console.log(`Spotter écoute sur ${path}`);
  });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => { db.close(); process.exit(0); }));
}
