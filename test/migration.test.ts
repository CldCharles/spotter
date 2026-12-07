import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { openDatabase } from '../src/server/database';

let dir = '';
afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

it('moves a single-user database to several users, all existing data owned by the owner', () => {
  dir = mkdtempSync(join(tmpdir(), 'spotter-'));
  const path = join(dir, 'v2.sqlite');
  const v2 = new Database(path);
  v2.exec(`
    CREATE TABLE user (id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE programs (id TEXT PRIMARY KEY, name TEXT NOT NULL, exercises TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE workouts (id TEXT PRIMARY KEY, program_id TEXT, program_name TEXT NOT NULL, started_at TEXT NOT NULL, finished_at TEXT NOT NULL, exercises TEXT NOT NULL);
    CREATE TABLE body_profile (id INTEGER PRIMARY KEY CHECK (id = 1), height_cm REAL, birth_date TEXT);
    CREATE TABLE body_measurements (id TEXT PRIMARY KEY, date TEXT NOT NULL, weight_kg REAL NOT NULL, body_fat_percent REAL, waist_cm REAL);
    INSERT INTO user VALUES (1, 'charles', 'hash');
    INSERT INTO sessions VALUES ('token', 9999999999999);
    INSERT INTO programs VALUES ('p1', 'Pull', '[]', '2026-11-01');
    INSERT INTO workouts VALUES ('w1', 'p1', 'Pull', '2026-11-01T10:00:00Z', '2026-11-01T11:00:00Z', '[]');
    INSERT INTO body_profile VALUES (1, 178, '1996-03-14');
    INSERT INTO body_measurements VALUES ('m1', '2026-11-01', 76, NULL, NULL);
    PRAGMA user_version = 2;`);
  v2.close();

  const db = openDatabase(path);
  try {
    expect(db.pragma('user_version', { simple: true })).toBe(7);
    expect(db.prepare('SELECT id, username, is_owner, gym FROM users').all()).toEqual([{ id: 1, username: 'charles', is_owner: 1, gym: 'gymbox-sinchon-1' }]);
    for (const table of ['sessions', 'programs', 'workouts', 'body_profile', 'body_measurements']) {
      expect(db.prepare(`SELECT user_id FROM ${table}`).all(), table).toEqual([{ user_id: 1 }]);
    }
    expect(db.pragma('foreign_key_check')).toEqual([]);
    // Deleting a user deletes everything that belongs to them.
    db.prepare('DELETE FROM users WHERE id = 1').run();
    for (const table of ['sessions', 'programs', 'workouts', 'body_profile', 'body_measurements', 'tickets']) {
      expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get(), table).toEqual({ n: 0 });
    }
  } finally { db.close(); }
});

it('refuses to migrate data that belongs to no account, and leaves the database untouched', () => {
  dir = mkdtempSync(join(tmpdir(), 'spotter-'));
  const path = join(dir, 'orphan.sqlite');
  const v2 = new Database(path);
  v2.exec(`
    CREATE TABLE user (id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE programs (id TEXT PRIMARY KEY, name TEXT NOT NULL, exercises TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE workouts (id TEXT PRIMARY KEY, program_id TEXT, program_name TEXT NOT NULL, started_at TEXT NOT NULL, finished_at TEXT NOT NULL, exercises TEXT NOT NULL);
    CREATE TABLE body_profile (id INTEGER PRIMARY KEY CHECK (id = 1), height_cm REAL, birth_date TEXT);
    CREATE TABLE body_measurements (id TEXT PRIMARY KEY, date TEXT NOT NULL, weight_kg REAL NOT NULL, body_fat_percent REAL, waist_cm REAL);
    INSERT INTO programs VALUES ('p1', 'Pull', '[]', '2026-11-01');
    PRAGMA user_version = 2;`);
  v2.close();
  expect(() => openDatabase(path)).toThrow(/FOREIGN KEY/);
  const after = new Database(path);
  expect(after.pragma('user_version', { simple: true })).toBe(2);
  expect(after.prepare('SELECT count(*) AS n FROM programs').get()).toEqual({ n: 1 });
  after.close();
});

it('never gives a deleted account’s id to a new account', () => {
  const db = openDatabase(':memory:');
  const add = (name: string) => Number(db.prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'h', 'now')").run(name).lastInsertRowid);
  add('owner');
  const deleted = add('lea');
  db.prepare('DELETE FROM users WHERE id = ?').run(deleted);
  expect(add('tom')).toBeGreaterThan(deleted);
  db.close();
});

it('adds the tickets table to a version 4 database, keeping its data', () => {
  dir = mkdtempSync(join(tmpdir(), 'spotter-'));
  const path = join(dir, 'v4.sqlite');
  const v4 = openDatabase(path);
  v4.pragma('user_version = 4');
  v4.exec(`DROP TABLE tickets; DROP INDEX users_by_google_sub;
           ALTER TABLE users DROP COLUMN google_sub; ALTER TABLE users DROP COLUMN google_email;`);
  v4.prepare("INSERT INTO users (username, password_hash, is_owner, created_at) VALUES ('charles', 'h', 1, 'now')").run();
  v4.prepare("INSERT INTO programs VALUES ('p1', 1, 'Pull', '[]', '2026-11-01')").run();
  v4.close();

  const db = openDatabase(path);
  try {
    expect(db.pragma('user_version', { simple: true })).toBe(7);
    expect(db.prepare('SELECT count(*) AS n FROM programs').get()).toEqual({ n: 1 });
    db.prepare("INSERT INTO tickets (id, user_id, kind, text, context, created_at, status) VALUES ('t1', 1, 'bug', 'Un bug précis', '{}', 'now', 'new')").run();
    db.prepare('DELETE FROM users WHERE id = 1').run();
    expect(db.prepare('SELECT count(*) AS n FROM tickets').get()).toEqual({ n: 0 });
  } finally { db.close(); }
});

it('adds the Google link to a version 5 database: existing accounts keep their password, unlinked', () => {
  dir = mkdtempSync(join(tmpdir(), 'spotter-'));
  const path = join(dir, 'v5.sqlite');
  const v5 = openDatabase(path);
  v5.pragma('user_version = 5');
  v5.exec(`DROP INDEX users_by_google_sub;
           ALTER TABLE tickets DROP COLUMN spec; ALTER TABLE tickets DROP COLUMN build_branch; ALTER TABLE tickets DROP COLUMN build_pr;
           ALTER TABLE users DROP COLUMN google_sub; ALTER TABLE users DROP COLUMN google_email;`);
  v5.prepare("INSERT INTO users (username, password_hash, is_owner, created_at) VALUES ('charles', 'scrypt-v1:a:b', 1, 'now')").run();
  v5.close();

  const db = openDatabase(path);
  try {
    expect(db.pragma('user_version', { simple: true })).toBe(7);
    expect(db.prepare('SELECT password_hash, google_sub, google_email FROM users').get())
      .toEqual({ password_hash: 'scrypt-v1:a:b', google_sub: null, google_email: null });
    const link = db.prepare('UPDATE users SET google_sub = ? WHERE id = ?');
    link.run('42', 1);
    db.prepare("INSERT INTO users (username, password_hash, created_at) VALUES ('lea', '', 'now')").run();
    expect(() => link.run('42', 2)).toThrow(/UNIQUE/);
  } finally { db.close(); }
});
