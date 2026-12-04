import type { WorkoutInput } from '../../shared/schemas';
import { api, ApiError } from '../lib/api';
import { currentScope, readJson, writeJson } from '../lib/storage';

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
  // Started for one user: if another user signs in on this phone meanwhile, stop at once,
  // so no workout is sent with the wrong session or removed from the wrong list.
  const scope = currentScope();
  for (const { id, workout } of pendingWorkouts()) {
    if (currentScope() !== scope) break;
    try {
      await send(id, workout);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 400)) break; // offline or signed out: retry later
      // Refused as invalid: retrying would never succeed, so set it aside instead of blocking the queue.
      writeJson(REJECTED_KEY, [...readJson<PendingWorkout[]>(REJECTED_KEY, []), { id, workout }]);
    }
    if (currentScope() !== scope) break;
    writeJson(KEY, pendingWorkouts().filter(pending => pending.id !== id));
  }
  return pendingWorkouts().length;
}
