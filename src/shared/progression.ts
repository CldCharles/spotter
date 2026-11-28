import type { PerformedSet, PlannedExercise } from './schemas.js';

// "Double progression": stay at the same load and add reps until every set reaches the top
// of the rep range, then add load and start again from the bottom of the range.

export type SuggestionReason = 'increase-load' | 'add-rep' | 'consolidate';

export interface Suggestion {
  weight: number;
  reps: number;
  reason: SuggestionReason;
}

type Plan = Pick<PlannedExercise, 'sets' | 'repsMin' | 'repsMax'>;

export function suggestNext(plan: Plan, lastSets: PerformedSet[], loadStep: number): Suggestion | null {
  const done = lastSets.filter(set => set.reps > 0);
  if (done.length === 0) return null;

  // Warm-up sets are lighter: judge the sets done at the heaviest load.
  const weight = Math.max(...done.map(set => set.weight));
  const workSets = done.filter(set => set.weight === weight);
  const fewestReps = Math.min(...workSets.map(set => set.reps));

  const rangeCompleted = workSets.length >= plan.sets && fewestReps >= plan.repsMax;
  if (rangeCompleted && loadStep > 0) return { weight: weight + loadStep, reps: plan.repsMin, reason: 'increase-load' };
  if (rangeCompleted) return { weight, reps: fewestReps + 1, reason: 'add-rep' };
  if (fewestReps < plan.repsMin) return { weight, reps: plan.repsMin, reason: 'consolidate' };
  return { weight, reps: Math.min(fewestReps + 1, plan.repsMax), reason: 'add-rep' };
}
