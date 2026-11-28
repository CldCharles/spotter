import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoData } from '../src/web/demo/demoData';

// Minimal in-memory Web Storage, as in a browser tab.
class MemoryStorage {
  private items = new Map<string, string>();
  getItem(key: string) { return this.items.get(key) ?? null; }
  setItem(key: string, value: string) { this.items.set(key, value); }
  removeItem(key: string) { this.items.delete(key); }
  clear() { this.items.clear(); }
}

describe('demo mode', () => {
  beforeEach(() => {
    Object.assign(globalThis, { sessionStorage: new MemoryStorage(), localStorage: new MemoryStorage() });
  });

  it('starts with programs, recent workouts and measurements, all in the past', () => {
    const today = new Date(2026, 10, 28, 12);
    const data = createDemoData(today);
    expect(data.programs).toHaveLength(3);
    expect(data.workouts.length).toBeGreaterThan(10);
    expect(data.workouts.every(w => new Date(w.finishedAt) < today)).toBe(true);
    expect(data.body.measurements).toHaveLength(4);
  });

  it('keeps changes in the tab only and never touches the real storage', async () => {
    const { enterDemo, leaveDemo } = await import('../src/web/demo/demoMode');
    const { api } = await import('../src/web/lib/api');
    enterDemo();
    const before = (await api.programs()).length;
    await api.saveProgram('d0000000-0000-4000-8000-0000000000ff', {
      name: 'Bras',
      exercises: [{ exerciseId: 'dumbbell-curl', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 60 }],
    });
    expect(await api.programs()).toHaveLength(before + 1);
    expect(localStorage.getItem('spotter.demo-data')).toBeNull();

    // Same validation as the server.
    await expect(api.saveProgram('d0000000-0000-4000-8000-0000000000fe', { name: '', exercises: [] })).rejects.toThrow();

    leaveDemo();
    enterDemo();
    expect(await api.programs()).toHaveLength(before);
    leaveDemo();
  });

  it('computes the last performance from the demo workouts', async () => {
    const { enterDemo, leaveDemo } = await import('../src/web/demo/demoMode');
    const { api } = await import('../src/web/lib/api');
    enterDemo();
    const last = await api.lastPerformances();
    expect(last['hs-iso-row']?.sets.length).toBeGreaterThan(0);
    leaveDemo();
  });
});
