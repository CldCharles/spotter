import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

// Each entry upgrades the schema by one version. Never edit a released migration: add one.
const MIGRATIONS = [
  `CREATE TABLE user (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     username TEXT NOT NULL,
     password_hash TEXT NOT NULL
   );
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     expires_at INTEGER NOT NULL
   );
   CREATE TABLE programs (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     exercises TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE TABLE workouts (
     id TEXT PRIMARY KEY,
     program_id TEXT,
     program_name TEXT NOT NULL,
     started_at TEXT NOT NULL,
     finished_at TEXT NOT NULL,
     exercises TEXT NOT NULL
   );
   CREATE INDEX workouts_by_date ON workouts (finished_at DESC);`,
  `CREATE TABLE body_profile (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     height_cm REAL,
     birth_date TEXT
   );
   CREATE TABLE body_measurements (
     id TEXT PRIMARY KEY,
     date TEXT NOT NULL,
     weight_kg REAL NOT NULL,
     body_fat_percent REAL,
     waist_cm REAL
   );
   CREATE INDEX body_measurements_by_date ON body_measurements (date DESC);`,
];

export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

function migrate(db: Db) {
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version > MIGRATIONS.length) throw new Error(`Base en version ${version}, plus récente que le code.`);
  MIGRATIONS.slice(version).forEach((sql, index) => {
    db.transaction(() => {
      db.exec(sql);
      db.pragma(`user_version = ${version + index + 1}`);
    })();
  });
}
