import { describe, expect, it } from 'vitest';
import type { Program } from '../src/shared/schemas';
import { findExercise } from '../src/shared/catalog';
import { createWorkout, currentExerciseIndex, prepareExercise, toWorkoutInput, workoutReducer, type ActiveWorkout } from '../src/web/workout/activeWorkout';

const program: Program = {
  id: '6f1c3f5e-6a55-4bd0-9d0e-4b2f9a3e1c11',
  name: 'Push',
  updatedAt: '2026-11-01T10:00:00.000Z',
  exercises: [
    { exerciseId: 'barbell-bench-press', sets: 2, repsMin: 8, repsMax: 10, restSeconds: 120 },
    { exerciseId: 'dumbbell-lateral-raise', sets: 2, repsMin: 12, repsMax: 15, restSeconds: 60 },
  ],
};

function started(): ActiveWorkout {
  const last = { 'barbell-bench-press': { date: '2026-11-20T10:00:00.000Z', sets: [{ weight: 60, reps: 10 }, { weight: 60, reps: 10 }] } };
  return createWorkout(program, last, id => findExercise(id)?.equipment ?? 'other');
}

describe('active workout', () => {
  it('prefills the sets with the suggestion; a new exercise starts with no load', () => {
    const workout = started();
    expect(workout.exercises[0]!.sets).toEqual([{ weight: 65, reps: 8, done: false }, { weight: 65, reps: 8, done: false }]);
    expect(workout.exercises[1]!.sets[0]).toEqual({ weight: null, reps: 15, done: false });
  });

  it('refuses to validate a set without a load or reps', () => {
    let workout = workoutReducer(started(), { type: 'complete-set', exercise: 1, set: 0 })!;
    expect(workout.exercises[1]!.sets[0]!.done).toBe(false);
    workout = workoutReducer(workout, { type: 'edit-set', exercise: 0, set: 0, changes: { reps: 0 } })!;
    workout = workoutReducer(workout, { type: 'complete-set', exercise: 0, set: 0 })!;
    expect(workout.exercises[0]!.sets[0]!.done).toBe(false);
  });

  it('makes the next sets follow a load change, until one has its own load', () => {
    let workout = workoutReducer(started(), { type: 'add-set', exercise: 1 })!;
    workout = workoutReducer(workout, { type: 'edit-set', exercise: 1, set: 1, changes: { weight: 8 } })!; // set 2 now has its own load
    workout = workoutReducer(workout, { type: 'edit-set', exercise: 1, set: 0, changes: { weight: 10 } })!;
    expect(workout.exercises[1]!.sets.map(set => set.weight)).toEqual([10, 8, 8]);
    workout = workoutReducer(workout, { type: 'edit-set', exercise: 1, set: 1, changes: { weight: 9 } })!;
    expect(workout.exercises[1]!.sets.map(set => set.weight)).toEqual([10, 9, 9]);
  });

  it('lets a later set be validated first, and an earlier one corrected without losing it', () => {
    let workout = workoutReducer(started(), { type: 'complete-set', exercise: 0, set: 1 })!;
    expect(workout.exercises[0]!.sets.map(set => set.done)).toEqual([false, true]);
    workout = workoutReducer(workout, { type: 'edit-set', exercise: 0, set: 1, changes: { reps: 6 } })!;
    expect(workout.exercises[0]!.sets[1]).toEqual({ weight: 65, reps: 6, done: true });
  });

  it('carries the load over to the following sets and moves on when an exercise is done', () => {
    let workout = started();
    workout = workoutReducer(workout, { type: 'edit-set', exercise: 0, set: 0, changes: { weight: 62.5 } })!;
    workout = workoutReducer(workout, { type: 'complete-set', exercise: 0, set: 0 })!;
    expect(workout.exercises[0]!.sets[1]!.weight).toBe(62.5);
    expect(currentExerciseIndex(workout)).toBe(0);
    workout = workoutReducer(workout, { type: 'complete-set', exercise: 0, set: 1 })!;
    expect(currentExerciseIndex(workout)).toBe(1);
  });

  it('never removes a set already done', () => {
    let workout = workoutReducer(started(), { type: 'complete-set', exercise: 0, set: 1 })!;
    workout = workoutReducer(workout, { type: 'remove-set', exercise: 0 })!;
    expect(workout.exercises[0]!.sets).toHaveLength(2);
  });

  it('saves only the sets done', () => {
    const workout = workoutReducer(started(), { type: 'complete-set', exercise: 0, set: 0 })!;
    const input = toWorkoutInput(workout)!;
    expect(input.exercises).toHaveLength(1);
    expect(input.exercises[0]!.sets).toEqual([{ weight: 65, reps: 8 }]);
  });

  it('has nothing to save when no set was done', () => {
    expect(toWorkoutInput(started())).toBeNull();
  });

  it('replaces an exercise, keeping the plan and computing the new suggestion', () => {
    const plan = { ...program.exercises[0]!, exerciseId: 'dumbbell-bench-press' };
    const last = { date: '2026-11-20T10:00:00.000Z', sets: [{ weight: 24, reps: 8 }, { weight: 24, reps: 8 }] };
    const workout = workoutReducer(started(), { type: 'replace-exercise', exercise: 0, replacement: prepareExercise(plan, last, 'dumbbell') })!;
    expect(workout.exercises[0]!.plan).toEqual({ ...program.exercises[0], exerciseId: 'dumbbell-bench-press' });
    expect(workout.exercises[0]!.sets).toEqual([{ weight: 24, reps: 9, done: false }, { weight: 24, reps: 9, done: false }]);
    expect(workout.exercises[1]).toEqual(started().exercises[1]);
  });

  it('never replaces an exercise that has a validated set', () => {
    const before = workoutReducer(started(), { type: 'complete-set', exercise: 0, set: 0 })!;
    const replacement = prepareExercise({ ...program.exercises[0]!, exerciseId: 'dumbbell-bench-press' }, null, 'dumbbell');
    expect(workoutReducer(before, { type: 'replace-exercise', exercise: 0, replacement })).toBe(before);
  });
});
