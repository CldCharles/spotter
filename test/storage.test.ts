import { beforeEach, expect, it } from 'vitest';
import { clearScope, readJson, setStorageScope, writeJson } from '../src/web/lib/storage';

class MemoryStorage {
  items = new Map<string, string>();
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, value); }
  removeItem(key: string) { this.items.delete(key); }
  get length() { return this.items.size; }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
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

it('merges pending workouts saved before and after accounts instead of dropping some', () => {
  local.setItem('spotter.u1.outbox', JSON.stringify([{ id: 'new' }]));
  local.setItem('spotter.outbox', JSON.stringify([{ id: 'old' }]));
  setStorageScope(1, true);
  expect(readJson('spotter.outbox', [])).toEqual([{ id: 'new' }, { id: 'old' }]);
});

it('removes everything kept for a deleted account, and nothing of the others', () => {
  setStorageScope(2);
  writeJson('spotter.outbox', [1]);
  writeJson('spotter.active-workout', { id: 'w' });
  setStorageScope(3);
  writeJson('spotter.outbox', [2]);
  setStorageScope(2);
  clearScope();
  expect([...local.items.keys()]).toEqual(['spotter.u3.outbox']);
});

it('stops sending pending workouts when another user signs in meanwhile', async () => {
  const { flushOutbox } = await import('../src/web/workout/outbox');
  const sent: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    sent.push(String(url));
    setStorageScope(9); // another user signs in while the first request is on its way
    return Response.json({});
  }) as typeof fetch;
  setStorageScope(2);
  writeJson('spotter.outbox', [{ id: 'a', workout: {} }, { id: 'b', workout: {} }]);
  await flushOutbox();
  globalThis.fetch = realFetch;
  expect(sent).toHaveLength(1);
  setStorageScope(2);
  expect(readJson<{ id: string }[]>('spotter.outbox', []).map(w => w.id)).toEqual(['a', 'b']);
});
