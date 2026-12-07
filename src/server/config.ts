import { fileURLToPath } from 'node:url';

// Every setting comes from the environment, with safe development defaults.
export interface Config {
  production: boolean;
  host: string;
  port: number;
  /** Listen on this Unix socket instead of host:port (the preproduction has no network). */
  socketPath: string | null;
  databasePath: string;
  /** Exact public origin (https://gym.example.com). Writes from any other origin are refused. */
  publicOrigin: string;
  /** Maximum number of accounts, owner included. */
  maxUsers: number;
  /** Sign-in with Google, off unless both values are set. */
  google: { clientId: string; clientSecret: string } | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const publicOrigin = env.PUBLIC_ORIGIN ?? (production ? '' : 'http://localhost:5180');
  if (!/^https?:\/\/[^/]+$/.test(publicOrigin)) throw new Error('PUBLIC_ORIGIN doit être une origine sans slash final, par exemple https://gym.example.com.');
  return {
    production,
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 3010),
    socketPath: env.SOCKET_PATH || null,
    databasePath: env.DATABASE_PATH ?? fileURLToPath(new URL('../../data/spotter.sqlite', import.meta.url)),
    publicOrigin,
    maxUsers: Number(env.MAX_USERS ?? 20),
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
      : null,
  };
}
