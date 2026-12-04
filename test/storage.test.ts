import { beforeEach, expect, it } from 'vitest';
import { readJson, setStorageScope, writeJson } from '../src/web/lib/storage';

class MemoryStorage {
  items = new Map<string, string>();
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, value); }
  removeItem(key: string) { this.items.delete(key); }
}

let local: MemoryStorage;
beforeEach(() => {
  local = new MemoryStorage();
  Object.assign(globalThis, { localStorage: local, sessionStorage: new MemoryStorage() });
});

it('keeps each user’s data on the phone apart (shared phone)', () => {
  setStorageScope(2);
  writeJson('spotter.outbox', ['workout of user 2']);
  setStorageScope(3);
  expect(readJson('spotter.outbox', [])).toEqual([]);
  setStorageScope(2);
  expect(readJson('spotter.outbox', [])).toEqual(['workout of user 2']);
  expect([...local.items.keys()]).toEqual(['spotter.u2.outbox']);
});

it('gives the data saved before accounts existed to the owner only', () => {
  local.setItem('spotter.active-workout', '{"id":"w"}');
  setStorageScope(5);
  expect(readJson('spotter.active-workout', null)).toBeNull();
  setStorageScope(1, true);
  expect(readJson('spotter.active-workout', null)).toEqual({ id: 'w' });
  expect(local.getItem('spotter.active-workout')).toBeNull();
});
