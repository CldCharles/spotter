import { z } from 'zod';
import { EQUIPMENT, GYMS, MUSCLES, PATTERNS, findExercise, type GymId } from './catalog.js';

// Data shared by the API and the app. The server validates every write with these schemas.

/** Exercises created by a user have ids "custom-<uuid>"; the server checks they are the user's. */
export const CUSTOM_PREFIX = 'custom-';
export const isCustomExercise = (id: string) => id.startsWith(CUSTOM_PREFIX);
const customId = z.string().regex(/^custom-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const exerciseId = z.string().refine(id => findExercise(id) !== undefined || customId.safeParse(id).success, 'Exercice inconnu.');

export const customExerciseInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  muscle: z.enum(MUSCLES),
  equipment: z.enum(EQUIPMENT),
  pattern: z.enum(PATTERNS).nullable(),
}).strict();

export const gymSchema = z.object({
  gym: z.enum(Object.keys(GYMS) as [GymId, ...GymId[]]).nullable(),
}).strict();

export const customIdSchema = customId;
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

export const bodyProfileSchema = z.object({
  heightCm: z.number().min(100).max(250).nullable(),
  birthDate: z.iso.date().nullable(),
}).strict();

export const measurementInputSchema = z.object({
  date: z.iso.date(),
  weightKg: z.number().min(20).max(300),
  bodyFatPercent: z.number().min(2).max(70).nullable(),
  waistCm: z.number().min(30).max(250).nullable(),
}).strict();

export const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
}).strict();

const newPassword = z.string().min(12, 'Au moins 12 caractères.').max(256);

const invitationCode = z.string().trim().min(1).max(32);
// ASCII only: uniqueness ignores case (SQLite NOCASE), which only folds ASCII letters.
const newUsername = z.string().trim().regex(/^[A-Za-z0-9._-]{3,32}$/, '3 à 32 lettres sans accent, chiffres, points, tirets.');

export const signupSchema = z.object({
  code: invitationCode,
  username: newUsername,
  password: newPassword,
  /** Acceptance of the privacy notice, required to create an account. */
  consent: z.literal(true),
}).strict();

export const changePasswordSchema = z.object({
  current: z.string().min(1).max(256),
  next: newPassword,
}).strict();

/** Before going to Google: sign in, or create an account (invitation, username, consent). */
export const googleStartSchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('login') }).strict(),
  z.object({ intent: z.literal('signup'), code: invitationCode, username: newUsername, consent: z.literal(true) }).strict(),
]);

/** For the signed-in user: link a Google account (password required), or confirm with it before deleting the account. */
export const googleAccountStartSchema = z.discriminatedUnion('intent', [
  z.object({ intent: z.literal('link'), password: z.string().min(1).max(256) }).strict(),
  z.object({ intent: z.literal('confirm') }).strict(),
]);

export const deleteAccountSchema = z.object({
  /** Absent for an account without password, confirmed with Google just before. */
  password: z.string().min(1).max(256).optional(),
}).strict();

export type PlannedExercise = z.infer<typeof plannedExerciseSchema>;
export type ProgramInput = z.infer<typeof programInputSchema>;
export type PerformedSet = z.infer<typeof performedSetSchema>;
export type WorkoutInput = z.infer<typeof workoutInputSchema>;
export type BodyProfile = z.infer<typeof bodyProfileSchema>;
export type MeasurementInput = z.infer<typeof measurementInputSchema>;
export type CustomExerciseInput = z.infer<typeof customExerciseInputSchema>;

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

export interface Measurement extends MeasurementInput {
  id: string;
}

export interface BodyData {
  profile: BodyProfile;
  /** Most recent first. */
  measurements: Measurement[];
}

export interface CurrentUser {
  id: number;
  username: string;
  isOwner: boolean;
  /** The user's gym: its machines are offered on top of the generic exercises. */
  gym: GymId | null;
  /** The linked Google account (its address when Google gave a verified one). */
  google: { email: string | null } | null;
  /** False for an account created with Google. */
  hasPassword: boolean;
}

export interface Seats {
  used: number;
  max: number;
}

export interface CustomExercise extends CustomExerciseInput {
  id: string;
}
