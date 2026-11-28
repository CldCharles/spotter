import { createHash, randomBytes } from 'node:crypto';
import type { Db } from '../database.js';
import { hashPassword, verifyPassword } from './password.js';

// Single-user authentication: one account, created from the terminal (see setup.ts).
// A login opens a session: the browser keeps a random token in an HttpOnly cookie and the
// database keeps only its SHA-256 hash, so a database leak does not leak usable sessions.

export const SESSION_DAYS = 90;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

export class AuthError extends Error {
  constructor(readonly code: 'INVALID_CREDENTIALS' | 'RATE_LIMITED', readonly status: number) {
    super(code);
  }
}

interface UserRow {
  username: string;
  password_hash: string;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function createAuthService(db: Db, now = () => Date.now()) {
  const failures = new Map<string, number[]>();

  function recentFailures(client: string) {
    const recent = (failures.get(client) ?? []).filter(time => now() - time < FAILURE_WINDOW_MS);
    failures.set(client, recent);
    return recent;
  }

  return {
    hasUser(): boolean {
      return db.prepare('SELECT 1 FROM user').get() !== undefined;
    },

    /** Creates or replaces the account. Replacing it signs out every device. */
    async setUser(username: string, password: string) {
      const hash = await hashPassword(password);
      db.transaction(() => {
        db.prepare('INSERT OR REPLACE INTO user (id, username, password_hash) VALUES (1, ?, ?)').run(username, hash);
        db.prepare('DELETE FROM sessions').run();
      })();
    },

    /** Returns a new session token, or throws AuthError. */
    async login(username: string, password: string, client: string): Promise<string> {
      if (recentFailures(client).length >= MAX_FAILURES) throw new AuthError('RATE_LIMITED', 429);
      const user = db.prepare('SELECT username, password_hash FROM user').get() as UserRow | undefined;
      // The password is checked even for a wrong username, so both cases take the same time.
      const passwordOk = await verifyPassword(password, user?.password_hash ?? 'scrypt-v1:0:00');
      if (!user || user.username !== username || !passwordOk) {
        recentFailures(client).push(now());
        throw new AuthError('INVALID_CREDENTIALS', 401);
      }
      failures.delete(client);
      const token = randomBytes(32).toString('base64url');
      const expiresAt = now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
      db.prepare('INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)').run(hashToken(token), expiresAt);
      return token;
    },

    /** The username behind a session token, or null if the token is unknown or expired. */
    userFor(token: string | undefined): string | null {
      if (!token) return null;
      const row = db.prepare(
        'SELECT username FROM sessions, user WHERE token_hash = ? AND expires_at > ?',
      ).get(hashToken(token), now()) as { username: string } | undefined;
      return row?.username ?? null;
    },

    logout(token: string | undefined) {
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
