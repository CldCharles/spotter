import { describe, expect, it } from 'vitest';
import { catalogFor, findExercise } from '../src/shared/catalog';
import { findAlternatives, MAX_ALTERNATIVES } from '../src/web/exercises/alternatives';
import type { ExerciseInfo } from '../src/web/exercises/types';

const myPress: ExerciseInfo = { id: 'custom-0b0d4c1e-1f2a-4b3c-8d4e-5f6a7b8c9d0e', name: 'Ma presse', muscle: 'chest', equipment: 'other', pattern: 'horizontal-push', custom: true };
const myMachine: ExerciseInfo = { id: 'custom-1b0d4c1e-1f2a-4b3c-8d4e-5f6a7b8c9d0e', name: 'Machine pecs du sous-sol', muscle: 'chest', equipment: 'other', pattern: null, custom: true };
const sinchon: ExerciseInfo[] = [...catalogFor('gymbox-sinchon-1'), myPress, myMachine];
const generic = catalogFor(null);
const benchPress = findExercise('barbell-bench-press')!;
const ids = (list: ExerciseInfo[]) => list.map(exercise => exercise.id);

describe('alternative exercises', () => {
  it('recommends two exercises at most', () => {
    expect(MAX_ALTERNATIVES).toBe(2);
    expect(findAlternatives(benchPress, sinchon, [])).toHaveLength(2);
  });

  it('recommends the same movement first, the gym’s machines before generic exercises, by name', () => {
    const recommended = findAlternatives(benchPress, sinchon, []);
    expect(recommended.every(exercise => exercise.pattern === 'horizontal-push' && exercise.gym)).toBe(true);
    const names = recommended.map(exercise => exercise.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'fr')));
  });

  it('falls back on the same muscle group when the same movement runs out', () => {
    const samePattern = sinchon.filter(exercise => exercise.pattern === 'horizontal-push' && exercise.id !== 'dumbbell-bench-press').map(exercise => exercise.id);
    const recommended = findAlternatives(benchPress, sinchon, samePattern);
    expect(recommended[0]!.id).toBe('dumbbell-bench-press');
    expect(recommended[1]!.muscle).toBe('chest');
    expect(recommended[1]!.pattern).not.toBe('horizontal-push');
  });

  it('never recommends the exercise itself or one already in the workout', () => {
    const first = findAlternatives(benchPress, sinchon, []);
    expect(ids(first)).not.toContain('barbell-bench-press');
    const second = ids(findAlternatives(benchPress, sinchon, ids(first)));
    expect(second).toHaveLength(2);
    expect(second.some(id => ids(first).includes(id))).toBe(false);
  });

  it('keeps to the user’s gym: machines of another gym are never recommended', () => {
    expect(findAlternatives(benchPress, generic, []).some(exercise => exercise.gym)).toBe(false);
  });

  it('compares an exercise without a pattern by muscle group only', () => {
    const recommended = findAlternatives(myMachine, [...generic, myMachine], []);
    expect(recommended).toHaveLength(2);
    expect(recommended.every(exercise => exercise.muscle === 'chest')).toBe(true);
  });

  it('recommends nothing when nothing fits', () => {
    expect(findAlternatives(benchPress, [benchPress], [])).toEqual([]);
  });
});
