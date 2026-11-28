import { z } from 'zod';
import { findExercise } from './catalog.js';

// Data shared by the API and the app. The server validates every write with these schemas.

const exerciseId = z.string().refine(id => findExercise(id) !== undefined, 'Exercice inconnu.');
const isoDate = z.iso.datetime();

export const plannedExerciseSchema = z.object({
  exerciseId,
  sets: z.int().min(1).max(10),
  repsMin: z.int().min(1).max(50),
  repsMax: z.int().min(1).max(50),
  restSeconds: z.int().min(0).max(600),
}).strict().refine(plan => plan.repsMin <= plan.repsMax, { message: 'Fourchette de répétitions invalide.', path: ['repsMax'] });

export const programInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  exercises: z.array(plannedExerciseSchema).min(1).max(20),
}).strict();

export const performedSetSchema = z.object({
  weight: z.number().min(0).max(500),
  reps: z.int().min(0).max(100),
}).strict();

export const workoutInputSchema = z.object({
  programId: z.uuid().nullable(),
  programName: z.string().trim().min(1).max(60),
  startedAt: isoDate,
  finishedAt: isoDate,
  exercises: z.array(z.object({
    plan: plannedExerciseSchema,
    sets: z.array(performedSetSchema).max(20),
  }).strict()).min(1).max(20),
}).strict();

export const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
}).strict();

export type PlannedExercise = z.infer<typeof plannedExerciseSchema>;
export type ProgramInput = z.infer<typeof programInputSchema>;
export type PerformedSet = z.infer<typeof performedSetSchema>;
export type WorkoutInput = z.infer<typeof workoutInputSchema>;

export interface Program extends ProgramInput {
  id: string;
  updatedAt: string;
}

export interface Workout extends WorkoutInput {
  id: string;
}

/** The sets done for an exercise during the most recent workout that included it. */
export interface LastPerformance {
  date: string;
  sets: PerformedSet[];
}
