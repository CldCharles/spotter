import type { WorkoutInput } from '../../shared/schemas';
import { api, ApiError } from '../lib/api';
import { readJson, writeJson } from '../lib/storage';

// Finished workouts waiting to reach the server. A workout is written here first, then sent;
// it leaves the outbox only once the server confirms it. Sending is idempotent (PUT by id),
// so a retry after a lost response cannot create a duplicate.

const KEY = 'spotter.outbox';

export interface PendingWorkout {
  id: string;
  workout: WorkoutInput;
}

export const pendingWorkouts = () => readJson<PendingWorkout[]>(KEY, []);

export function addToOutbox(entry: PendingWorkout) {
  writeJson(KEY, [...pendingWorkouts().filter(pending => pending.id !== entry.id), entry]);
}

/** Sends every pending workout. Returns how many are still waiting. */
export async function flushOutbox(): Promise<number> {
  for (const { id, workout } of pendingWorkouts()) {
    try {
      await api.saveWorkout(id, workout);
    } catch (error) {
      // Rejected as invalid: retrying would never succeed, so drop it rather than block the queue.
      if (error instanceof ApiError && error.status === 400) console.error('Séance refusée par le serveur', error.code);
      else break; // offline or signed out: keep it for later
    }
    writeJson(KEY, pendingWorkouts().filter(pending => pending.id !== id));
  }
  return pendingWorkouts().length;
}
