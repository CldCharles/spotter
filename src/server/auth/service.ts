import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { Db } from '../database.js';
import type { CurrentUser, Seats } from '../../shared/schemas.js';
import type { GymId } from '../../shared/catalog.js';
import { hashPassword, verifyPassword } from './password.js';
import type { GoogleIdentity } from './google.js';

// Accounts, sessions and invitations.
//
// - The owner account is created from the terminal (see setup.ts). Friends join with a
//   single-use invitation code made by the owner, within a maximum number of accounts.
// - A login opens a session: the browser keeps a random token in an HttpOnly cookie and the
//   database keeps only its SHA-256 hash, so a database leak does not leak usable sessions.
//   Invitation codes are stored hashed for the same reason.
// - An account can also be linked to a Google account (google.ts) and, if it was created with
//   Google, have no password at all.

export const SESSION_DAYS = 90;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
/** Failed attempts (logins, invitation codes) allowed per 15 minutes, per address and in total. */
const MAX_FAILURES_PER_CLIENT = 10;
const MAX_FAILURES_TOTAL = 50;
/** Invitation codes avoid characters that are easy to confuse (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** How long a confirmation with Google lets an account without password be deleted. */
const CONFIRMATION_MS = 10 * 60 * 1000;
/** Checked when a username has no account (or no password), so every login takes the same time. */
const DUMMY_HASH = 'scrypt-v1:0:00';

export type AuthErrorCode =
  | 'INVALID_CREDENTIALS' | 'RATE_LIMITED' | 'INVALID_INVITATION' | 'NO_SEATS' | 'USERNAME_TAKEN' | 'FORBIDDEN'
  | 'GOOGLE_FAILED' | 'GOOGLE_EXPIRED' | 'GOOGLE_UNKNOWN' | 'GOOGLE_TAKEN' | 'GOOGLE_MISMATCH' | 'GOOGLE_ALREADY_LINKED' | 'NO_PASSWORD';

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode, readonly status: number) {
    super(code);
  }
}

interface UserRow {
  id: number;
  username: string;
  /** '' for an account created with Google. */
  password_hash: string;
  is_owner: number;
  gym: GymId | null;
  google_sub: string | null;
  google_email: string | null;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
/** "ab cd-ef" and "ABCDEF" are the same code. */
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
const toUser = (row: UserRow): CurrentUser => ({
  id: row.id,
  username: row.username,
  isOwner: row.is_owner === 1,
  gym: row.gym,
  google: row.google_sub ? { email: row.google_email } : null,
  hasPassword: row.password_hash !== '',
});

export function createAuthService(db: Db, options: { maxUsers: number }, now = () => Date.now()) {
  const failures = new Map<string, number[]>(); // client address → times of failed attempts
  const confirmations = new Map<number, number>(); // user id → time of the last confirmation with Google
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

  const userById = (id: number) => db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  const findGoogle = (sub: string) => db.prepare('SELECT * FROM users WHERE google_sub = ?').get(sub) as UserRow | undefined;

  /** Throws if the invitation, the places or the username do not allow a new account. */
  function checkNewAccount(codeHash: string, username: string) {
    const invitation = db.prepare('SELECT used_at FROM invitations WHERE code_hash = ?').get(codeHash) as { used_at: string | null } | undefined;
    if (!invitation || invitation.used_at) throw new AuthError('INVALID_INVITATION', 400);
    if (seats().used >= options.maxUsers) throw new AuthError('NO_SEATS', 409);
    if (findUser(username)) throw new AuthError('USERNAME_TAKEN', 409);
  }

  /** Creates the account and uses up the invitation. Call inside a transaction, after checkNewAccount. */
  function insertAccount(codeHash: string, username: string, passwordHash: string, google: GoogleIdentity | null): number {
    const at = new Date(now()).toISOString();
    const { lastInsertRowid } = db.prepare(
      'INSERT INTO users (username, password_hash, is_owner, created_at, consented_at, google_sub, google_email) VALUES (?, ?, 0, ?, ?, ?, ?)',
    ).run(username, passwordHash, at, at, google?.sub ?? null, google?.email ?? null);
    db.prepare('UPDATE invitations SET used_by = ?, used_at = ? WHERE code_hash = ?').run(lastInsertRowid, at, codeHash);
    return Number(lastInsertRowid);
  }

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
          // Taking back the account also removes a Google link someone else may have added.
          db.prepare('UPDATE users SET username = ?, password_hash = ?, google_sub = NULL, google_email = NULL WHERE id = ?').run(username, hash, owner.id);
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
        const passwordOk = await verifyPassword(password, user?.password_hash || DUMMY_HASH);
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
          checkNewAccount(codeHash, input.username);
          return insertAccount(codeHash, input.username, hash, null);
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
        const user = userById(userId);
        if (!user || !(await verifyPassword(current, user.password_hash))) throw new AuthError('INVALID_CREDENTIALS', 401);
        failures.delete(`user:${userId}`);
        const hash = await hashPassword(next);
        db.transaction(() => {
          db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, userId);
          db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, sha256(token));
        })();
      });
    },

    /**
     * Deletes the account and, through the foreign keys, all of its data. Not the owner's.
     * Proof that it is really the user: the password or, for an account without password, a
     * confirmation with Google in the last 10 minutes.
     */
    deleteAccount(userId: number, password: string | undefined): Promise<void> {
      return oneAtATime(async () => {
        recordAttempt(`user:${userId}`);
        const user = userById(userId);
        if (!user) throw new AuthError('INVALID_CREDENTIALS', 401);
        if (user.password_hash === '') {
          const confirmed = confirmations.get(userId);
          if (confirmed === undefined || now() - confirmed > CONFIRMATION_MS) throw new AuthError('INVALID_CREDENTIALS', 401);
          confirmations.delete(userId);
        } else if (password === undefined || !(await verifyPassword(password, user.password_hash))) {
          throw new AuthError('INVALID_CREDENTIALS', 401);
        }
        failures.delete(`user:${userId}`);
        if (user.is_owner === 1) throw new AuthError('FORBIDDEN', 403);
        db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      });
    },

    /** Counts a sign-in attempt with Google as failed until it succeeds; throws when over the limit. */
    countAttempt(client: string) {
      recordAttempt(client);
    },

    attemptSucceeded(client: string) {
      failures.delete(client);
    },

    /** Before going to Google to create an account: tells right away if the invitation or the username is wrong. */
    checkGoogleSignup(input: { code: string; username: string }, client: string) {
      recordAttempt(client); // cleared once the account exists, like a password sign-up
      checkNewAccount(sha256(normalizeCode(input.code)), input.username);
    },

    /** Session token of the account linked to this Google account. */
    loginWithGoogle(identity: GoogleIdentity): string {
      const user = findGoogle(identity.sub);
      if (!user) throw new AuthError('GOOGLE_UNKNOWN', 404);
      if (identity.email && identity.email !== user.google_email) {
        db.prepare('UPDATE users SET google_email = ? WHERE id = ?').run(identity.email, user.id);
      }
      return openSession(user.id);
    },

    /** Creates an account with an invitation and a Google account, without password. */
    signupWithGoogle(input: { code: string; username: string }, identity: GoogleIdentity): string {
      const codeHash = sha256(normalizeCode(input.code));
      const userId = db.transaction(() => {
        if (findGoogle(identity.sub)) throw new AuthError('GOOGLE_TAKEN', 409);
        checkNewAccount(codeHash, input.username);
        return insertAccount(codeHash, input.username, '', identity);
      })();
      return openSession(userId);
    },

    /**
     * Before going to Google to link: the account has a password, given right, and no Google
     * account yet (to change it, unlink first). A stolen session cannot add a lasting way in.
     */
    checkCanLink(userId: number, password: string): Promise<void> {
      return oneAtATime(async () => {
        recordAttempt(`user:${userId}`);
        const user = userById(userId);
        if (!user) throw new AuthError('INVALID_CREDENTIALS', 401);
        if (user.google_sub) throw new AuthError('GOOGLE_ALREADY_LINKED', 409);
        if (!(await verifyPassword(password, user.password_hash || DUMMY_HASH))) throw new AuthError('INVALID_CREDENTIALS', 401);
        failures.delete(`user:${userId}`);
      });
    },

    /** Links the signed-in user's account to a Google account that no other account uses. */
    linkGoogle(userId: number, identity: GoogleIdentity) {
      db.transaction(() => {
        if (userById(userId)?.google_sub) throw new AuthError('GOOGLE_ALREADY_LINKED', 409);
        const other = findGoogle(identity.sub);
        if (other) throw new AuthError('GOOGLE_TAKEN', 409);
        db.prepare('UPDATE users SET google_sub = ?, google_email = ? WHERE id = ?').run(identity.sub, identity.email, userId);
      })();
    },

    /**
     * Refused for an account without password: it would have no way to sign in. Signs out every
     * other device, in case they were signed in with the Google account being removed.
     */
    unlinkGoogle(userId: number, token: string) {
      const user = userById(userId);
      if (!user) throw new AuthError('INVALID_CREDENTIALS', 401);
      if (user.password_hash === '') throw new AuthError('NO_PASSWORD', 409);
      db.transaction(() => {
        db.prepare('UPDATE users SET google_sub = NULL, google_email = NULL WHERE id = ?').run(userId);
        db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, sha256(token));
      })();
    },

    /** Proof, for an account without password, that the person is its owner (before deleting it). */
    confirmWithGoogle(userId: number, identity: GoogleIdentity) {
      const user = userById(userId);
      if (!user?.google_sub || user.google_sub !== identity.sub) throw new AuthError('GOOGLE_MISMATCH', 403);
      confirmations.set(userId, now());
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
