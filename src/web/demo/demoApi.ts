import {
  bodyProfileSchema, customExerciseInputSchema, gymSchema, measurementInputSchema, programInputSchema, workoutInputSchema,
} from '../../shared/schemas';
import { lastPerformances } from '../../shared/stats';
import type { z } from 'zod';
import { ApiError, type Api } from '../lib/api';
import { compareText } from '../lib/format';
import { readJson, writeJson } from '../lib/storage';
import { createDemoData, type DemoData } from './demoData';

// The API as it behaves in demo mode: same functions and same validation as the server, but the
// data lives in this browser tab only (sessionStorage). Guests never reach the real server.

const KEY = 'spotter.demo-data';

function read(): DemoData {
  return readJson<DemoData | null>(KEY, null) ?? createDemoData();
}

/** Applies a change to the demo data and saves it. */
function update(change: (data: DemoData) => void) {
  const data = read();
  change(data);
  writeJson(KEY, data);
}

const byName = (a: { name: string }, b: { name: string }) => compareText(a.name, b.name);
/** The guest; screens show "Invité" in the language in use (t.demo.guest). */
const guest = (gym: DemoData['gym']) => ({ id: 0, username: 'guest', isOwner: false, gym, google: null, hasPassword: true });

/** Validates like the server: invalid input is a 400 error, not a crash. */
function validate<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError(400, 'INVALID_INPUT');
  return result.data;
}

/** Removes an item by id, or answers 404 like the server when there is none. */
function without<T extends { id: string }>(list: T[], id: string): T[] {
  if (!list.some(item => item.id === id)) throw new ApiError(404, 'NOT_FOUND');
  return list.filter(item => item.id !== id);
}

export const demoApi: Api = {
  me: async () => guest(read().gym),
  login: async () => undefined,
  logout: async () => undefined, // leaving the demo clears the whole tab storage
  // Accounts are real things: none of this exists in the demo.
  signup: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  seats: async () => ({ used: 0, max: 0 }),
  authOptions: async () => ({ google: false }),
  startGoogle: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  startGoogleAccount: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  unlinkGoogle: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  changePassword: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  deleteAccount: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  createInvitation: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  setGym: async input => {
    const { gym } = validate(gymSchema, { gym: input });
    update(data => { data.gym = gym; });
    return guest(gym);
  },

  customExercises: async () => [...read().exercises].sort(byName),
  saveCustomExercise: async (id, input) => {
    const exercise = { id, ...validate(customExerciseInputSchema, input) };
    update(data => { data.exercises = [...data.exercises.filter(e => e.id !== id), exercise]; });
    return exercise;
  },
  deleteCustomExercise: async id => update(data => { data.exercises = without(data.exercises, id); }),

  programs: async () => [...read().programs].sort(byName),
  saveProgram: async (id, input) => {
    const program = { id, ...validate(programInputSchema, input), updatedAt: new Date().toISOString() };
    update(data => { data.programs = [...data.programs.filter(p => p.id !== id), program]; });
    return program;
  },
  deleteProgram: async id => update(data => { data.programs = without(data.programs, id); }),

  workouts: async () => [...read().workouts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)),
  lastPerformances: async () => lastPerformances(read().workouts),
  saveWorkout: async (id, input) => {
    const workout = { id, ...validate(workoutInputSchema, input) };
    update(data => { data.workouts = [...data.workouts.filter(w => w.id !== id), workout]; });
    return workout;
  },
  deleteWorkout: async id => update(data => { data.workouts = without(data.workouts, id); }),
  importWorkouts: async list => {
    const valid = list.map(({ id, workout }) => ({ id, ...validate(workoutInputSchema, workout) }));
    update(data => { data.workouts = [...data.workouts.filter(w => !valid.some(v => v.id === w.id)), ...valid]; });
    return { saved: valid.length };
  },

  body: async () => {
    const { body } = read();
    return { ...body, measurements: [...body.measurements].sort((a, b) => b.date.localeCompare(a.date)) };
  },
  saveProfile: async input => {
    const profile = validate(bodyProfileSchema, input);
    update(data => { data.body.profile = profile; });
    return profile;
  },
  saveMeasurement: async (id, input) => {
    const measurement = { id, ...validate(measurementInputSchema, input) };
    update(data => { data.body.measurements = [...data.body.measurements.filter(m => m.id !== id), measurement]; });
    return measurement;
  },
  deleteMeasurement: async id => update(data => { data.body.measurements = without(data.body.measurements, id); }),

  // Reports reach the owner: they need a real account.
  sendTicket: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  myTickets: async () => [],
  reviewTickets: async () => { throw new ApiError(403, 'DEMO_MODE'); },
  decideTicket: async () => { throw new ApiError(403, 'DEMO_MODE'); },
};
