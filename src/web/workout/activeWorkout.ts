import { LOAD_STEP, type Equipment } from '../../shared/catalog';
import { suggestNext, type Suggestion } from '../../shared/progression';
import type { LastPerformance, PlannedExercise, Program, WorkoutInput } from '../../shared/schemas';

/** Same limit as the server schema. */
export const MAX_SETS = 20;

// The workout in progress, as a pure reducer: easy to test, and easy to save to the phone
// after every change so that closing the app or losing the signal never loses a set.

export interface DraftSet {
  /** Null until known: a first time on an exercise starts empty rather than at 0 kg. */
  weight: number | null;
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
  | { type: 'replace-exercise'; exercise: number; replacement: ActiveExercise }
  | { type: 'end' };

/** Builds a new workout from a program, prefilled with the suggested load and reps. */
export function createWorkout(
  program: Program,
  lastPerformances: Record<string, LastPerformance>,
  equipmentOf: (exerciseId: string) => Equipment,
): ActiveWorkout {
  return {
    id: crypto.randomUUID(),
    programId: program.id,
    programName: program.name,
    startedAt: new Date().toISOString(),
    exercises: program.exercises.map(plan => prepareExercise(plan, lastPerformances[plan.exerciseId] ?? null, equipmentOf(plan.exerciseId))),
  };
}

/** One exercise ready to be done: its sets prefilled with the suggested load and reps. */
export function prepareExercise(plan: PlannedExercise, last: LastPerformance | null, equipment: Equipment): ActiveExercise {
  const suggestion = last ? suggestNext(plan, last.sets, LOAD_STEP[equipment]) : null;
  // No history: the load is left empty (0 only makes sense for bodyweight work).
  const weight = suggestion?.weight ?? (equipment === 'bodyweight' ? 0 : null);
  const first: DraftSet = { weight, reps: suggestion?.reps ?? plan.repsMax, done: false };
  return { plan, last, suggestion, sets: Array.from({ length: plan.sets }, () => ({ ...first })) };
}

/** An exercise can be swapped for another until one of its sets is validated. */
export function canReplace(exercise: ActiveExercise) {
  return !exercise.sets.some(set => set.done);
}

export function workoutReducer(state: ActiveWorkout | null, action: WorkoutAction): ActiveWorkout | null {
  if (action.type === 'start') return action.workout;
  if (!state || action.type === 'end') return null;
  if (action.type === 'replace-exercise') {
    const before = state.exercises[action.exercise];
    if (!before || !canReplace(before)) return state; // never lose a validated set
    return { ...state, exercises: state.exercises.map((exercise, index) => (index === action.exercise ? action.replacement : exercise)) };
  }

  return {
    ...state,
    exercises: state.exercises.map((exercise, index) => (index === action.exercise ? updateExercise(exercise, action) : exercise)),
  };
}

function updateExercise(exercise: ActiveExercise, action: Exclude<WorkoutAction, { type: 'start' | 'end' | 'replace-exercise' }>): ActiveExercise {
  const sets = [...exercise.sets];
  switch (action.type) {
    case 'edit-set': {
      const before = sets[action.set]!;
      sets[action.set] = { ...before, ...action.changes };
      const weight = action.changes.weight;
      if (weight !== undefined) {
        // The next sets follow the load, unless they were done or given a load of their own.
        for (let index = action.set + 1; index < sets.length; index++) {
          const set = sets[index]!;
          if (set.done || set.weight !== before.weight) break;
          sets[index] = { ...set, weight };
        }
      }
      break;
    }
    case 'complete-set': {
      const completed = sets[action.set]!;
      if (!canComplete(completed)) break;
      sets[action.set] = { ...completed, done: true };
      // Sets still without a load take this one.
      sets.forEach((set, index) => {
        if (index > action.set && !set.done && set.weight === null) sets[index] = { ...set, weight: completed.weight };
      });
      break;
    }
    case 'reopen-set':
      sets[action.set] = { ...sets[action.set]!, done: false };
      break;
    case 'add-set': {
      if (sets.length >= MAX_SETS) break;
      const model = sets.at(-1) ?? { weight: null, reps: exercise.plan.repsMax, done: false };
      sets.push({ ...model, done: false });
      break;
    }
    case 'remove-set':
      if (sets.length > 1 && !sets.at(-1)!.done) sets.pop();
      break;
  }
  return { ...exercise, sets };
}

/** A set can be validated once it has a load and at least one rep. */
export function canComplete(set: DraftSet): set is DraftSet & { weight: number } {
  return set.weight !== null && set.reps > 0;
}

/** Index of the first exercise with a set left to do, or -1 when everything is done. */
export function currentExerciseIndex(workout: ActiveWorkout) {
  return workout.exercises.findIndex(exercise => exercise.sets.some(set => !set.done));
}

/** What gets saved: only the sets actually done, and only the exercises that have some. */
export function toWorkoutInput(workout: ActiveWorkout): WorkoutInput | null {
  const exercises = workout.exercises
    .map(({ plan, sets }) => ({ plan, sets: sets.filter(set => set.done && canComplete(set)).map(({ weight, reps }) => ({ weight: weight ?? 0, reps })) }))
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
