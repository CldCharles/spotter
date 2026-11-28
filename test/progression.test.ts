import { describe, expect, it } from 'vitest';
import { suggestNext } from '../src/shared/progression';

const plan = { sets: 3, repsMin: 8, repsMax: 12 };
const sets = (weight: number, ...reps: number[]) => reps.map(r => ({ weight, reps: r }));

describe('suggestNext (double progression)', () => {
  it('has nothing to suggest without history', () => {
    expect(suggestNext(plan, [], 5)).toBeNull();
  });

  it('adds load once every set reaches the top of the range', () => {
    expect(suggestNext(plan, sets(60, 12, 12, 12), 5)).toEqual({ weight: 65, reps: 8, reason: 'increase-load' });
  });

  it('adds a rep while the range is not completed', () => {
    expect(suggestNext(plan, sets(60, 12, 11, 9), 5)).toEqual({ weight: 60, reps: 10, reason: 'add-rep' });
  });

  it('keeps the load and aims for the bottom of the range after a hard session', () => {
    expect(suggestNext(plan, sets(60, 8, 6, 5), 5)).toEqual({ weight: 60, reps: 8, reason: 'consolidate' });
  });

  it('ignores lighter warm-up sets', () => {
    expect(suggestNext(plan, [...sets(30, 15), ...sets(60, 12, 12, 12)], 5)?.weight).toBe(65);
  });

  it('does not add load when fewer sets than planned were done', () => {
    expect(suggestNext(plan, sets(60, 12, 12), 5)?.reason).toBe('add-rep');
  });

  it('progresses with reps only for bodyweight exercises', () => {
    expect(suggestNext(plan, sets(0, 12, 12, 12), 0)).toEqual({ weight: 0, reps: 13, reason: 'add-rep' });
  });
});
