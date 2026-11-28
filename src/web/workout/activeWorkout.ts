import { findExercise, LOAD_STEP } from '../../shared/catalog';
import { suggestNext, type Suggestion } from '../../shared/progression';
import type { LastPerformance, PlannedExercise, Program, WorkoutInput } from '../../shared/schemas';

/** Same limit as the server schema. */
export const MAX_SETS = 20;

// The workout in progress, as a pure reducer: easy to test, and easy to save to the phone
// after every change so that closing the app or losing the signal never loses a set.

export interface DraftSet {
  weight: number;
  reps: number;
  done: boolean;
}

export interface ActiveExercise {
  plan: PlannedExercise;
  last: LastPerformance | null;
  suggestion: Suggestion | null;
  sets: DraftSet[];
}

export interface ActiveWorkout {
  id: string;
  programId: string;
  programName: string;
  startedAt: string;
  exercises: ActiveExercise[];
}

export type WorkoutAction =
  | { type: 'start'; workout: ActiveWorkout }
  | { type: 'edit-set'; exercise: number; set: number; changes: Partial<Pick<DraftSet, 'weight' | 'reps'>> }
  | { type: 'complete-set'; exercise: number; set: number }
  | { type: 'reopen-set'; exercise: number; set: number }
  | { type: 'add-set'; exercise: number }
  | { type: 'remove-set'; exercise: number }
  | { type: 'end' };

/** Builds a new workout from a program, prefilled with the suggested load and reps. */
export function createWorkout(program: Program, lastPerformances: Record<string, LastPerformance>): ActiveWorkout {
  return {
    id: crypto.randomUUID(),
    programId: program.id,
    programName: program.name,
    startedAt: new Date().toISOString(),
    exercises: program.exercises.map(plan => {
      const last = lastPerformances[plan.exerciseId] ?? null;
      const equipment = findExercise(plan.exerciseId)?.equipment ?? 'stack';
      const suggestion = last ? suggestNext(plan, last.sets, LOAD_STEP[equipment]) : null;
      const first: DraftSet = { weight: suggestion?.weight ?? 0, reps: suggestion?.reps ?? plan.repsMax, done: false };
      return { plan, last, suggestion, sets: Array.from({ length: plan.sets }, () => ({ ...first })) };
    }),
  };
}

export function workoutReducer(state: ActiveWorkout | null, action: WorkoutAction): ActiveWorkout | null {
  if (action.type === 'start') return action.workout;
  if (!state || action.type === 'end') return null;

  return {
    ...state,
    exercises: state.exercises.map((exercise, index) => (index === action.exercise ? updateExercise(exercise, action) : exercise)),
  };
}

function updateExercise(exercise: ActiveExercise, action: Exclude<WorkoutAction, { type: 'start' | 'end' }>): ActiveExercise {
  const sets = [...exercise.sets];
  switch (action.type) {
    case 'edit-set':
      sets[action.set] = { ...sets[action.set]!, ...action.changes };
      break;
    case 'complete-set': {
      const { weight } = sets[action.set]!;
      // The following sets usually use the same load: carry it over to the ones not done yet.
      return {
        ...exercise,
        sets: sets.map((set, index) => {
          if (index === action.set) return { ...set, done: true };
          return index > action.set && !set.done ? { ...set, weight } : set;
        }),
      };
    }
    case 'reopen-set':
      sets[action.set] = { ...sets[action.set]!, done: false };
      break;
    case 'add-set': {
      if (sets.length >= MAX_SETS) break;
      const model = sets.at(-1) ?? { weight: 0, reps: exercise.plan.repsMax, done: false };
      sets.push({ ...model, done: false });
      break;
    }
    case 'remove-set':
      if (sets.length > 1 && !sets.at(-1)!.done) sets.pop();
      break;
  }
  return { ...exercise, sets };
}

/** Index of the first exercise with a set left to do, or -1 when everything is done. */
export function currentExerciseIndex(workout: ActiveWorkout) {
  return workout.exercises.findIndex(exercise => exercise.sets.some(set => !set.done));
}

/** What gets saved: only the sets actually done, and only the exercises that have some. */
export function toWorkoutInput(workout: ActiveWorkout): WorkoutInput | null {
  const exercises = workout.exercises
    .map(({ plan, sets }) => ({ plan, sets: sets.filter(set => set.done).map(({ weight, reps }) => ({ weight, reps })) }))
    .filter(exercise => exercise.sets.length > 0);
  if (exercises.length === 0) return null;
  return {
    programId: workout.programId,
    programName: workout.programName,
    startedAt: workout.startedAt,
    finishedAt: new Date().toISOString(),
    exercises,
  };
}
