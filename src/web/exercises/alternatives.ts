import { compareText } from '../lib/format';
import type { ExerciseInfo } from './types';

// Exercises that can replace another one (machine taken, missing, or not to the user's taste).
// Simple rules, no AI: first the exercises with the same movement pattern, which work the same
// muscles in the same way, then the other exercises for the same muscle group. Only the best
// two are recommended: the full list stays one tap away.

export const MAX_ALTERNATIVES = 2;

/**
 * @param current  the exercise to replace
 * @param choices  what the user can choose from: their gym's catalog and their own exercises
 * @param excluded ids already in the workout or program, never proposed twice
 */
export function findAlternatives(current: ExerciseInfo, choices: readonly ExerciseInfo[], excluded: Iterable<string>): ExerciseInfo[] {
  const skip = new Set(excluded).add(current.id);
  // An exercise without a pattern (a custom one) is only compared by muscle group.
  const isSamePattern = (exercise: ExerciseInfo) => current.pattern !== null && exercise.pattern === current.pattern;

  return choices
    .filter(exercise => !skip.has(exercise.id) && (isSamePattern(exercise) || exercise.muscle === current.muscle))
    .sort((a, b) => Number(isSamePattern(b)) - Number(isSamePattern(a)) || kind(a) - kind(b) || compareText(a.name, b.name))
    .slice(0, MAX_ALTERNATIVES);
}

/** The gym's machines first (they usually have a photo), then generic exercises, then the user's own. */
function kind(exercise: ExerciseInfo) {
  if (exercise.custom) return 2;
  return exercise.gym ? 0 : 1;
}
