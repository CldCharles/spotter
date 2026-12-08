import { CATALOG, type Equipment, type Muscle } from '../../shared/catalog';
import type { CustomExercise, ProgramInput, WorkoutInput } from '../../shared/schemas';
import { messages } from '../i18n/i18n';
import { toKg, UNNAMED_WORKOUT, type StrongExport, type StrongWorkout, type WeightUnit } from './strong';

// From a Strong export to Spotter: which exercise each Strong name becomes, then the workouts
// and programs to save. Pure functions, tested in test/strong-import.test.ts.

const BY_STRONG_NAME = new Map(CATALOG.flatMap(exercise => (exercise.strong ?? []).map(name => [name.toLowerCase(), exercise.id])));

/** The Spotter exercise for a Strong name: a catalog alias, or a custom exercise of the same name. */
export function matchExercise(strongName: string, custom: CustomExercise[]): string | null {
  const name = strongName.trim().toLowerCase();
  return BY_STRONG_NAME.get(name) ?? custom.find(exercise => exercise.name.trim().toLowerCase() === name)?.id ?? null;
}

/** Strong writes the equipment in brackets: "Bench Press (Dumbbell)". */
export function guessEquipment(strongName: string): Equipment {
  const bracket = /\(([^)]+)\)\s*$/.exec(strongName)?.[1]?.toLowerCase() ?? '';
  if (bracket.includes('smith')) return 'smith';
  if (bracket.includes('barbell') || bracket.includes('ez bar')) return 'barbell';
  if (bracket.includes('dumbbell') || bracket.includes('kettlebell')) return 'dumbbell';
  if (bracket.includes('cable')) return 'cable';
  if (bracket.includes('machine')) return 'stack';
  if (bracket.includes('plate')) return 'plate';
  if (bracket.includes('bodyweight') || bracket.includes('assisted')) return 'bodyweight';
  return 'other';
}

const MUSCLE_WORDS: [Muscle, RegExp][] = [
  ['arms', /curl|tricep|bicep|skull|pushdown/i],
  ['shoulders', /shoulder|lateral|raise|delt|oiseau|face pull|upright|military|overhead/i],
  ['back', /row|pull|lat|deadlift|shrug|chin|dos/i],
  ['legs', /squat|leg|lunge|calf|hip|glute|thrust|ischio|jambe/i],
  ['core', /crunch|abs|abdo|plank|sit up|core/i],
  ['chest', /bench|chest|fly|press|dip|push up|pec/i],
];

/** A first guess of the muscle group from the name; the user can change it before importing. */
export function guessMuscle(strongName: string): Muscle {
  return MUSCLE_WORDS.find(([, words]) => words.test(strongName))?.[0] ?? 'chest';
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const LIMIT = 20; // exercises per workout and sets per exercise, as the server allows
const PLANNED_SETS = 10; // sets of a planned exercise, as the server allows

export interface ConvertedWorkout {
  workout: StrongWorkout;
  input: WorkoutInput;
}

/**
 * Builds the Spotter workouts. `exerciseIds` gives the Spotter id of every Strong name.
 * Values beyond the app's limits are clamped (500 kg, 100 reps, 20 sets, 20 exercises; the plan
 * of an exercise counts 10 sets at most, the sets done are all kept).
 */
export function toWorkoutInputs(data: StrongExport, unit: WeightUnit, exerciseIds: Map<string, string>): ConvertedWorkout[] {
  return data.workouts.flatMap(workout => {
    const exercises = workout.exercises.slice(0, LIMIT).flatMap(exercise => {
      const exerciseId = exerciseIds.get(exercise.name);
      if (!exerciseId) return [];
      const sets = exercise.sets.slice(0, LIMIT).map(set => ({ weight: clamp(toKg(set.weight, unit), 0, 500), reps: clamp(set.reps, 0, 100) }));
      const reps = sets.map(set => clamp(set.reps, 1, 50));
      return [{
        plan: {
          exerciseId,
          sets: Math.max(1, Math.min(sets.length, PLANNED_SETS)),
          repsMin: Math.min(...reps),
          repsMax: Math.max(...reps),
          restSeconds: clamp(Math.round(exercise.restSeconds ?? 90), 0, 600),
        },
        sets,
      }];
    });
    if (exercises.length === 0) return [];
    return [{
      workout,
      input: {
        programId: null,
        programName: (workout.name === UNNAMED_WORKOUT ? messages().import.untitled : workout.name).slice(0, 60) || messages().import.untitled,
        startedAt: workout.startedAt,
        finishedAt: workout.finishedAt,
        exercises,
      },
    }];
  });
}

/**
 * Programs rebuilt from the workouts' names (Strong exports workouts, not routines): for each
 * name used at least `minUses` times, the exercises of its most recent workout.
 */
export function programsFrom(workouts: ConvertedWorkout[], minUses = 3): ProgramInput[] {
  const byName = new Map<string, ConvertedWorkout[]>();
  for (const converted of workouts) {
    byName.set(converted.input.programName, [...(byName.get(converted.input.programName) ?? []), converted]);
  }
  return [...byName.entries()]
    .filter(([, list]) => list.length >= minUses)
    .map(([name, list]) => {
      const latest = list.reduce((a, b) => (a.input.finishedAt > b.input.finishedAt ? a : b));
      return { name, exercises: latest.input.exercises.map(exercise => exercise.plan) };
    });
}
