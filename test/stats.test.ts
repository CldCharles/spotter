import { describe, expect, it } from 'vitest';
import type { Workout } from '../src/shared/schemas';
import { ageOn, bodyMassIndex, estimatedOneRepMax, exerciseProgress, personalRecords, startOfWeek, workoutsPerWeek } from '../src/shared/stats';

const plan = (exerciseId: string) => ({ exerciseId, sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 });

function workout(finishedAt: string, exercises: Record<string, [number, number][]>): Workout {
  return {
    id: crypto.randomUUID(),
    programId: null,
    programName: 'Test',
    startedAt: finishedAt,
    finishedAt,
    exercises: Object.entries(exercises).map(([id, sets]) => ({ plan: plan(id), sets: sets.map(([weight, reps]) => ({ weight, reps })) })),
  };
}

const history = [
  workout('2026-11-10T10:00:00.000Z', { 'hs-iso-row': [[50, 12], [50, 10]], 'pull-up': [[0, 8]] }),
  workout('2026-11-17T10:00:00.000Z', { 'hs-iso-row': [[55, 8], [55, 8]], 'pull-up': [[0, 10]] }),
  workout('2026-11-24T10:00:00.000Z', { 'hs-iso-row': [[55, 10]] }),
];

describe('stats', () => {
  it('estimates the one-rep max with the Epley formula', () => {
    expect(estimatedOneRepMax({ weight: 100, reps: 1 })).toBe(100);
    expect(estimatedOneRepMax({ weight: 60, reps: 10 })).toBe(80);
    expect(estimatedOneRepMax({ weight: 60, reps: 0 })).toBe(0);
  });

  it('keeps the best set of each workout, oldest first', () => {
    expect(exerciseProgress([...history].reverse(), 'hs-iso-row').map(p => p.value)).toEqual([70, 69.7, 73.3]);
  });

  it('scores bodyweight exercises by reps', () => {
    expect(exerciseProgress(history, 'pull-up').map(p => p.value)).toEqual([8, 10]);
  });

  it('lists the best set ever per exercise, latest record first', () => {
    const records = personalRecords(history);
    expect(records.map(r => [r.exerciseId, r.set])).toEqual([
      ['hs-iso-row', { weight: 55, reps: 10 }],
      ['pull-up', { weight: 0, reps: 10 }],
    ]);
  });

  it('counts workouts per week, this week last', () => {
    const weeks = workoutsPerWeek(history, 3, new Date(2026, 10, 26));
    expect(weeks).toEqual([
      { weekStart: '2026-11-09', count: 1 },
      { weekStart: '2026-11-16', count: 1 },
      { weekStart: '2026-11-23', count: 1 },
    ]);
  });

  it('starts weeks on Monday', () => {
    expect(startOfWeek(new Date(2026, 10, 29)).getDate()).toBe(23); // Sunday → previous Monday
    expect(startOfWeek(new Date(2026, 10, 23)).getDate()).toBe(23);
  });

  it('computes body mass index and age', () => {
    expect(bodyMassIndex(76, 178)).toBe(24);
    expect(ageOn('1996-03-14', new Date(2026, 2, 13))).toBe(29);
    expect(ageOn('1996-03-14', new Date(2026, 2, 14))).toBe(30);
  });
});
