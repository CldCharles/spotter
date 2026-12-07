import { expect, it } from 'vitest';
import { openDatabase } from '../src/server/database';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readOwner, seedPreview } from '../src/server/preview/seed';
import { createTrainingRepository } from '../src/server/training/repository';
import { createBodyRepository } from '../src/server/body/repository';

// The preproduction database: fictional data, the owner's credentials carried over.

it('fills a fresh database with fictional data and keeps the owner credentials', () => {
  const db = openDatabase(':memory:');
  seedPreview(db, { username: 'charles', password_hash: 'scrypt-v1:sel:empreinte' }, Date.parse('2026-12-07T00:00:00Z'));
  expect(db.prepare('SELECT username, password_hash, is_owner FROM users').all())
    .toEqual([{ username: 'charles', password_hash: 'scrypt-v1:sel:empreinte', is_owner: 1 }]);
  expect(createTrainingRepository(db).listPrograms(1)).toHaveLength(3);
  expect(db.prepare('SELECT count(*) AS n FROM workouts').get()).toEqual({ n: 24 });
  expect(createBodyRepository(db).read(1).measurements).toHaveLength(8);
  expect(db.prepare("SELECT count(*) AS n FROM tickets WHERE status = 'new'").get()).toEqual({ n: 2 });
});

it('creates an owner that no password opens before the owner chose one', () => {
  const db = openDatabase(':memory:');
  seedPreview(db, null);
  expect(db.prepare('SELECT username, password_hash FROM users').get()).toEqual({ username: 'testeur', password_hash: 'scrypt-v1:0:00' });
});

it('reads the preview account only from a well-formed owner file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'spotter-owner-'));
  const file = join(dir, 'owner.json');
  expect(readOwner(join(dir, 'absent.json'))).toBeNull();
  writeFileSync(file, JSON.stringify({ username: 'charles', password_hash: 'scrypt-v1:ab:cd' }));
  expect(readOwner(file)).toEqual({ username: 'charles', password_hash: 'scrypt-v1:ab:cd' });
  writeFileSync(file, JSON.stringify({ username: 'x', password_hash: 'en clair' }));
  expect(() => readOwner(file)).toThrow(/illisible/);
});
