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
  // v3: several users. Every row now belongs to a user; the existing account becomes the owner
  // (id 1) and keeps all its data. Tables are rebuilt because SQLite cannot add a foreign key.
  // Data without an account fails the foreign keys: the whole migration is rolled back, loudly.
  `CREATE TABLE users (
     id INTEGER PRIMARY KEY AUTOINCREMENT, -- never reused: a deleted account's id stays dead
     username TEXT NOT NULL UNIQUE COLLATE NOCASE,
     password_hash TEXT NOT NULL,
     is_owner INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     consented_at TEXT
   );
   INSERT INTO users (id, username, password_hash, is_owner, created_at)
     SELECT 1, username, password_hash, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM user;
   DROP TABLE user;

   CREATE TABLE sessions_v3 (
     token_hash TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL
   );
   INSERT INTO sessions_v3 SELECT token_hash, 1, expires_at FROM sessions;
   DROP TABLE sessions;
   ALTER TABLE sessions_v3 RENAME TO sessions;

   CREATE TABLE programs_v3 (
     id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     exercises TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   INSERT INTO programs_v3 SELECT id, 1, name, exercises, updated_at FROM programs;
   DROP TABLE programs;
   ALTER TABLE programs_v3 RENAME TO programs;
   CREATE INDEX programs_by_user ON programs (user_id);

   CREATE TABLE workouts_v3 (
     id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     program_id TEXT,
     program_name TEXT NOT NULL,
     started_at TEXT NOT NULL,
     finished_at TEXT NOT NULL,
     exercises TEXT NOT NULL
   );
   INSERT INTO workouts_v3 SELECT id, 1, program_id, program_name, started_at, finished_at, exercises FROM workouts;
   DROP TABLE workouts;
   ALTER TABLE workouts_v3 RENAME TO workouts;
   CREATE INDEX workouts_by_user_date ON workouts (user_id, finished_at DESC);

   CREATE TABLE body_profile_v3 (
     user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
     height_cm REAL,
     birth_date TEXT
   );
   INSERT INTO body_profile_v3 SELECT 1, height_cm, birth_date FROM body_profile;
   DROP TABLE body_profile;
   ALTER TABLE body_profile_v3 RENAME TO body_profile;

   CREATE TABLE body_measurements_v3 (
     id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     date TEXT NOT NULL,
     weight_kg REAL NOT NULL,
     body_fat_percent REAL,
     waist_cm REAL
   );
   INSERT INTO body_measurements_v3 SELECT id, 1, date, weight_kg, body_fat_percent, waist_cm FROM body_measurements;
   DROP TABLE body_measurements;
   ALTER TABLE body_measurements_v3 RENAME TO body_measurements;
   CREATE INDEX body_measurements_by_user_date ON body_measurements (user_id, date DESC);

   CREATE TABLE invitations (
     code_hash TEXT PRIMARY KEY,
     created_at TEXT NOT NULL,
     used_by INTEGER REFERENCES users (id) ON DELETE SET NULL,
     used_at TEXT
   );`,
  // v4: each user's gym (the owner trains at Gymbox Sinchon 1), and exercises created by users.
  `ALTER TABLE users ADD COLUMN gym TEXT;
   UPDATE users SET gym = 'gymbox-sinchon-1' WHERE is_owner = 1;
   CREATE TABLE custom_exercises (
     id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     muscle TEXT NOT NULL,
     equipment TEXT NOT NULL,
     pattern TEXT,
     created_at TEXT NOT NULL
   );
   CREATE INDEX custom_exercises_by_user ON custom_exercises (user_id);`,
  // v5: bug reports and ideas sent by users, sorted by an AI triage, decided by the owner.
  `CREATE TABLE tickets (
     id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     kind TEXT NOT NULL,
     text TEXT NOT NULL,
     context TEXT NOT NULL,
     created_at TEXT NOT NULL,
     status TEXT NOT NULL,
     triage TEXT,
     decision_note TEXT,
     decided_at TEXT
   );
   CREATE INDEX tickets_by_status ON tickets (status, created_at);
   CREATE INDEX tickets_by_user ON tickets (user_id, created_at);`,
  // v6: sign-in with Google. An account is linked to one Google account by its stable id
  // (`sub`); the address is only shown. An account created with Google has no password: its
  // password_hash is '' (verifyPassword refuses it).
  `ALTER TABLE users ADD COLUMN google_sub TEXT;
   ALTER TABLE users ADD COLUMN google_email TEXT;
   CREATE UNIQUE INDEX users_by_google_sub ON users (google_sub);`,
  // v7: building accepted tickets. The owner hands a checked specification to the build task,
  // which reports the branch (deployed on the preproduction) and the pull request.
  `ALTER TABLE tickets ADD COLUMN spec TEXT;
   ALTER TABLE tickets ADD COLUMN build_branch TEXT;
   ALTER TABLE tickets ADD COLUMN build_pr TEXT;`,
];

export function openDatabase(path: string): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

/**
 * For the ticket commands, which run beside the server: never creates nor migrates a
 * database (only the server does), and refuses one that is not at the code's version,
 * for example in the middle of an update. A concurrent writer is waited for (5 s by default).
 */
export function openCurrentDatabase(path: string, { readonly }: { readonly: boolean }): Db {
  const db = new Database(path, { readonly, fileMustExist: true });
  db.pragma('foreign_keys = ON');
  const version = db.pragma('user_version', { simple: true }) as number;
  if (version !== MIGRATIONS.length) {
    db.close();
    throw new Error(`Base en version ${version}, code en version ${MIGRATIONS.length} : réessayer après la mise à jour.`);
  }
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
