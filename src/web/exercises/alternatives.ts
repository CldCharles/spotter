import type { ExerciseInfo } from './types';

// Exercises that can replace another one (machine taken, missing, or not to the user's taste).
// Simple rules, no AI: first the exercises with the same movement pattern, which work the same
// muscles in the same way, then the other exercises for the same muscle group.

export interface Alternatives {
  samePattern: ExerciseInfo[];
  sameMuscle: ExerciseInfo[];
}

/**
 * @param current  the exercise to replace
 * @param choices  what the user can choose from: their gym's catalog and their own exercises
 * @param excluded ids already in the workout or program, never proposed twice
 */
export function findAlternatives(current: ExerciseInfo, choices: readonly ExerciseInfo[], excluded: Iterable<string>): Alternatives {
  const skip = new Set(excluded).add(current.id);
  const candidates = choices.filter(exercise => !skip.has(exercise.id)).sort(byKindThenName);
  // An exercise without a pattern (a custom one) is only compared by muscle group.
  const isSamePattern = (exercise: ExerciseInfo) => current.pattern !== null && exercise.pattern === current.pattern;

  return {
    samePattern: candidates.filter(isSamePattern),
    sameMuscle: candidates.filter(exercise => !isSamePattern(exercise) && exercise.muscle === current.muscle),
  };
}

/** The gym's machines first (they usually have a photo), then generic exercises, then the user's own. */
function kind(exercise: ExerciseInfo) {
  if (exercise.custom) return 2;
  return exercise.gym ? 0 : 1;
}

function byKindThenName(a: ExerciseInfo, b: ExerciseInfo) {
  return kind(a) - kind(b) || a.name.localeCompare(b.name, 'fr');
}
