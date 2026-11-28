import { findExercise } from '../../shared/catalog';
import type { Workout } from '../../shared/schemas';
import { formatSets } from '../lib/format';

/** The exercises of a finished workout, with the sets done. */
export function WorkoutSummary({ workout }: { workout: Workout }) {
  return (
    <ul className="space-y-1 text-sm">
      {workout.exercises.map(({ plan, sets }, index) => (
        <li key={index} className="flex gap-3">
          <span className="min-w-0 flex-1 truncate text-muted">{findExercise(plan.exerciseId)?.name ?? plan.exerciseId}</span>
          <span className="shrink-0 tabular-nums">{formatSets(sets, findExercise(plan.exerciseId)?.equipment === 'bodyweight')}</span>
        </li>
      ))}
    </ul>
  );
}
