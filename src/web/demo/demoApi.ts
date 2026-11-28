import {
  bodyProfileSchema, measurementInputSchema, programInputSchema, workoutInputSchema,
} from '../../shared/schemas';
import { lastPerformances } from '../../shared/stats';
import type { Api } from '../lib/api';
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

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'fr');

export const demoApi: Api = {
  me: async () => ({ username: 'Invité' }),
  login: async () => undefined,
  logout: async () => writeJson(KEY, null),

  programs: async () => [...read().programs].sort(byName),
  saveProgram: async (id, input) => {
    const program = { id, ...programInputSchema.parse(input), updatedAt: new Date().toISOString() };
    update(data => { data.programs = [...data.programs.filter(p => p.id !== id), program]; });
    return program;
  },
  deleteProgram: async id => update(data => { data.programs = data.programs.filter(p => p.id !== id); }),

  workouts: async () => [...read().workouts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt)),
  lastPerformances: async () => lastPerformances(read().workouts),
  saveWorkout: async (id, input) => {
    const workout = { id, ...workoutInputSchema.parse(input) };
    update(data => { data.workouts = [...data.workouts.filter(w => w.id !== id), workout]; });
    return workout;
  },
  deleteWorkout: async id => update(data => { data.workouts = data.workouts.filter(w => w.id !== id); }),

  body: async () => {
    const { body } = read();
    return { ...body, measurements: [...body.measurements].sort((a, b) => b.date.localeCompare(a.date)) };
  },
  saveProfile: async input => {
    const profile = bodyProfileSchema.parse(input);
    update(data => { data.body.profile = profile; });
    return profile;
  },
  saveMeasurement: async (id, input) => {
    const measurement = { id, ...measurementInputSchema.parse(input) };
    update(data => { data.body.measurements = [...data.body.measurements.filter(m => m.id !== id), measurement]; });
    return measurement;
  },
  deleteMeasurement: async id => update(data => { data.body.measurements = data.body.measurements.filter(m => m.id !== id); }),
};
