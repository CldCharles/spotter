import type { WorkoutInput } from '../../shared/schemas';
import { api, ApiError } from '../lib/api';
import { readJson, writeJson } from '../lib/storage';

// Finished workouts waiting to reach the server. A workout is written here first, then sent;
// it leaves the outbox only once the server confirms it. Sending is idempotent (PUT by id),
// so a retry after a lost response cannot create a duplicate.

const KEY = 'spotter.outbox';
/** Workouts the server refused as invalid: kept aside rather than deleted, never lost. */
const REJECTED_KEY = 'spotter.rejected';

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
  // Chosen once: if the app switches to the demo meanwhile, the next sends fail instead of
  // putting the owner's workouts into the guest's demo.
  const send = api.saveWorkout;
  for (const { id, workout } of pendingWorkouts()) {
    try {
      await send(id, workout);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 400)) break; // offline or signed out: retry later
      // Refused as invalid: retrying would never succeed, so set it aside instead of blocking the queue.
      writeJson(REJECTED_KEY, [...readJson<PendingWorkout[]>(REJECTED_KEY, []), { id, workout }]);
    }
    writeJson(KEY, pendingWorkouts().filter(pending => pending.id !== id));
  }
  return pendingWorkouts().length;
}
