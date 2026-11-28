import type { Program } from '../../shared/schemas';
import { api } from '../lib/api';
import { readJson, writeJson } from '../lib/storage';

// Programs are kept on the phone too, so a workout can be started without a signal in the gym.

const KEY = 'spotter.programs';

export async function loadPrograms(): Promise<Program[]> {
  try {
    const programs = await api.programs();
    writeJson(KEY, programs);
    return programs;
  } catch (error) {
    const saved = readJson<Program[] | null>(KEY, null);
    if (saved) return saved;
    throw error;
  }
}
