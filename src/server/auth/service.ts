import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { Db } from '../database.js';
import type { CurrentUser, Seats } from '../../shared/schemas.js';
import type { GymId } from '../../shared/catalog.js';
import { hashPassword, verifyPassword } from './password.js';

// Accounts, sessions and invitations.
//
// - The owner account is created from the terminal (see setup.ts). Friends join with a
//   single-use invitation code made by the owner, within a maximum number of accounts.
// - A login opens a session: the browser keeps a random token in an HttpOnly cookie and the
//   database keeps only its SHA-256 hash, so a database leak does not leak usable sessions.
//   Invitation codes are stored hashed for the same reason.

export const SESSION_DAYS = 90;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Failed attempts (logins, invitation codes) allowed per 15 minutes, per address and in total. */
const MAX_FAILURES_PER_CLIENT = 10;
const MAX_FAILURES_TOTAL = 50;
/** Invitation codes avoid characters that are easy to confuse (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type AuthErrorCode =
  | 'INVALID_CREDENTIALS' | 'RATE_LIMITED' | 'INVALID_INVITATION' | 'NO_SEATS' | 'USERNAME_TAKEN' | 'FORBIDDEN';

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode, readonly status: number) {
    super(code);
  }
}

interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  is_owner: number;
  gym: GymId | null;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
/** "ab cd-ef" and "ABCDEF" are the same code. */
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
const toUser = (row: UserRow): CurrentUser => ({ id: row.id, username: row.username, isOwner: row.is_owner === 1, gym: row.gym });

export function createAuthService(db: Db, options: { maxUsers: number }, now = () => Date.now()) {
  const failures = new Map<string, number[]>(); // client address → times of failed attempts
  let queue: Promise<unknown> = Promise.resolve();

  /** Password checks use 32 MB each (scrypt): run them one at a time, so a flood waits in line. */
  function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  }

  /** Counts the attempt as failed until proven otherwise; refuses when the limit is reached. */
  function recordAttempt(client: string) {
    for (const [key, times] of failures) {
      const recent = times.filter(time => now() - time < FAILURE_WINDOW_MS);
      if (recent.length > 0) failures.set(key, recent);
      else failures.delete(key);
    }
    const total = [...failures.values()].reduce((sum, times) => sum + times.length, 0);
    if ((failures.get(client)?.length ?? 0) >= MAX_FAILURES_PER_CLIENT || total >= MAX_FAILURES_TOTAL) {
      throw new AuthError('RATE_LIMITED', 429);
    }
    failures.set(client, [...(failures.get(client) ?? []), now()]);
  }

  function openSession(userId: number): string {
    const token = randomBytes(32).toString('base64url');
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(sha256(token), userId, now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    return token;
  }

  const findUser = (username: string) =>
    db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRow | undefined;

  function seats(): Seats {
    const { used } = db.prepare('SELECT count(*) AS used FROM users').get() as { used: number };
    return { used, max: options.maxUsers };
  }

  return {
    seats,

    hasOwner(): boolean {
      return db.prepare('SELECT 1 FROM users WHERE is_owner = 1').get() !== undefined;
    },

    /** Creates the owner account, or replaces its credentials (and signs it out everywhere). */
    async setOwner(username: string, password: string) {
      const hash = await hashPassword(password);
      db.transaction(() => {
        const owner = db.prepare('SELECT id FROM users WHERE is_owner = 1').get() as { id: number } | undefined;
        if (owner) {
          db.prepare('UPDATE users SET username = ?, password_hash = ? WHERE id = ?').run(username, hash, owner.id);
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(owner.id);
        } else {
          db.prepare('INSERT INTO users (username, password_hash, is_owner, created_at) VALUES (?, ?, 1, ?)')
            .run(username, hash, new Date(now()).toISOString());
        }
      })();
    },

    /** Returns a new session token, or throws AuthError. */
    login(username: string, password: string, client: string): Promise<string> {
      return oneAtATime(async () => {
        recordAttempt(client);
        const user = findUser(username);
        // The password is checked even for an unknown username, so both cases take the same time.
        const passwordOk = await verifyPassword(password, user?.password_hash ?? 'scrypt-v1:0:00');
        if (!user || !passwordOk) throw new AuthError('INVALID_CREDENTIALS', 401);
        failures.delete(client);
        return openSession(user.id);
      });
    },

    /** Creates an account with an invitation code and returns its session token. */
    signup(input: { code: string; username: string; password: string }, client: string): Promise<string> {
      return oneAtATime(async () => {
        recordAttempt(client); // wrong codes count as failures: codes cannot be guessed by trying
        const hash = await hashPassword(input.password);
        const codeHash = sha256(normalizeCode(input.code));
        const userId = db.transaction(() => {
          const invitation = db.prepare('SELECT used_at FROM invitations WHERE code_hash = ?').get(codeHash) as { used_at: string | null } | undefined;
          if (!invitation || invitation.used_at) throw new AuthError('INVALID_INVITATION', 400);
          if (seats().used >= options.maxUsers) throw new AuthError('NO_SEATS', 409);
          if (findUser(input.username)) throw new AuthError('USERNAME_TAKEN', 409);
          const at = new Date(now()).toISOString();
          const { lastInsertRowid } = db.prepare(
            'INSERT INTO users (username, password_hash, is_owner, created_at, consented_at) VALUES (?, ?, 0, ?, ?)',
          ).run(input.username, hash, at, at);
          db.prepare('UPDATE invitations SET used_by = ?, used_at = ? WHERE code_hash = ?').run(lastInsertRowid, at, codeHash);
          return Number(lastInsertRowid);
        })();
        failures.delete(client);
        return openSession(userId);
      });
    },

    /** The user behind a session token, or null if the token is unknown or expired. */
    userFor(token: string | undefined): CurrentUser | null {
      if (!token) return null;
      const row = db.prepare(
        'SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?',
      ).get(sha256(token), now()) as UserRow | undefined;
      return row ? toUser(row) : null;
    },

    logout(token: string | undefined) {
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    },

    /** Changes the password and signs out every other device. */
    changePassword(userId: number, current: string, next: string, token: string): Promise<void> {
      return oneAtATime(async () => {
        recordAttempt(`user:${userId}`); // a forgotten open session must not allow guessing
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
        if (!user || !(await verifyPassword(current, user.password_hash))) throw new AuthError('INVALID_CREDENTIALS', 401);
        failures.delete(`user:${userId}`);
        const hash = await hashPassword(next);
        db.transaction(() => {
          db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, userId);
          db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, sha256(token));
        })();
      });
    },

    /** Deletes the account and, through the foreign keys, all of its data. Not the owner's. */
    deleteAccount(userId: number, password: string): Promise<void> {
      return oneAtATime(async () => {
        recordAttempt(`user:${userId}`);
        const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
        if (!user || !(await verifyPassword(password, user.password_hash))) throw new AuthError('INVALID_CREDENTIALS', 401);
        failures.delete(`user:${userId}`);
        if (user.is_owner === 1) throw new AuthError('FORBIDDEN', 403);
        db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      });
    },

    setGym(userId: number, gym: GymId | null) {
      db.prepare('UPDATE users SET gym = ? WHERE id = ?').run(gym, userId);
    },

    /** A new single-use invitation code, e.g. "K7QP-M2XD". Only its hash is stored. */
    createInvitation(): string {
      const raw = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      db.prepare('INSERT INTO invitations (code_hash, created_at) VALUES (?, ?)').run(sha256(raw), new Date(now()).toISOString());
      return `${raw.slice(0, 4)}-${raw.slice(4)}`;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
