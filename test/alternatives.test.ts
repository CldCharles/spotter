import { describe, expect, it } from 'vitest';
import { catalogFor, findExercise } from '../src/shared/catalog';
import { findAlternatives } from '../src/web/exercises/alternatives';
import type { ExerciseInfo } from '../src/web/exercises/types';

const myPress: ExerciseInfo = { id: 'custom-0b0d4c1e-1f2a-4b3c-8d4e-5f6a7b8c9d0e', name: 'Ma presse', muscle: 'chest', equipment: 'other', pattern: 'horizontal-push', custom: true };
const myMachine: ExerciseInfo = { id: 'custom-1b0d4c1e-1f2a-4b3c-8d4e-5f6a7b8c9d0e', name: 'Machine pecs du sous-sol', muscle: 'chest', equipment: 'other', pattern: null, custom: true };
const choices: ExerciseInfo[] = [...catalogFor('gymbox-sinchon-1'), myPress, myMachine];
const benchPress = findExercise('barbell-bench-press')!;

describe('alternative exercises', () => {
  const { samePattern, sameMuscle } = findAlternatives(benchPress, choices, []);

  it('proposes the same movement first, then the same muscle group', () => {
    expect(samePattern.length).toBeGreaterThan(0);
    expect(samePattern.every(exercise => exercise.pattern === 'horizontal-push')).toBe(true);
    expect(sameMuscle.every(exercise => exercise.muscle === 'chest' && exercise.pattern !== 'horizontal-push')).toBe(true);
    expect(samePattern.map(exercise => exercise.id)).toContain('lf-chest-press');
    expect(sameMuscle.map(exercise => exercise.id)).toContain('dumbbell-fly');
  });

  it('lists the gym machines first, then generic exercises, then the user’s own, by name', () => {
    const kinds = samePattern.map(exercise => (exercise.custom ? 2 : exercise.gym ? 0 : 1));
    expect(kinds).toEqual([...kinds].sort());
    expect(samePattern.at(-1)).toBe(myPress);
    const machines = samePattern.filter(exercise => exercise.gym).map(exercise => exercise.name);
    expect(machines).toEqual([...machines].sort((a, b) => a.localeCompare(b, 'fr')));
  });

  it('never proposes the exercise itself or one already in the workout', () => {
    const ids = (alternatives: ReturnType<typeof findAlternatives>) => [...alternatives.samePattern, ...alternatives.sameMuscle].map(exercise => exercise.id);
    expect(ids(findAlternatives(benchPress, choices, []))).not.toContain('barbell-bench-press');
    const excluded = ids(findAlternatives(benchPress, choices, ['lf-chest-press', 'dumbbell-fly']));
    expect(excluded).not.toContain('lf-chest-press');
    expect(excluded).not.toContain('dumbbell-fly');
  });

  it('keeps to the user’s gym: machines of another gym are not choices', () => {
    const generic = catalogFor(null);
    expect(findAlternatives(benchPress, generic, []).samePattern.some(exercise => exercise.gym)).toBe(false);
  });

  it('compares an exercise without a pattern by muscle group only', () => {
    expect(sameMuscle).toContain(myMachine);
    const fromCustom = findAlternatives(myMachine, choices, []);
    expect(fromCustom.samePattern).toEqual([]);
    expect(fromCustom.sameMuscle.every(exercise => exercise.muscle === 'chest')).toBe(true);
    expect(fromCustom.sameMuscle).toContain(benchPress);
  });
});
