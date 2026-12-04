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
    expect(db.pragma('user_version', { simple: true })).toBe(3);
    expect(db.prepare('SELECT id, username, is_owner FROM users').all()).toEqual([{ id: 1, username: 'charles', is_owner: 1 }]);
    for (const table of ['sessions', 'programs', 'workouts', 'body_profile', 'body_measurements']) {
      expect(db.prepare(`SELECT user_id FROM ${table}`).all(), table).toEqual([{ user_id: 1 }]);
    }
    expect(db.pragma('foreign_key_check')).toEqual([]);
    // Deleting a user deletes everything that belongs to them.
    db.prepare('DELETE FROM users WHERE id = 1').run();
    for (const table of ['sessions', 'programs', 'workouts', 'body_profile', 'body_measurements']) {
      expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get(), table).toEqual({ n: 0 });
    }
  } finally { db.close(); }
});
