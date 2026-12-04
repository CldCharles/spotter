// Data kept on the phone: localStorage normally, sessionStorage in demo mode, so a guest's
// data never mixes with the owner's and disappears when the tab is closed.
// Keys are also scoped to the signed-in user ("spotter.u3.outbox"): on a shared phone, one
// user's workout in progress or unsent workouts can never be sent with another user's session.
// Storage can be unavailable (private browsing, full storage): never let it crash the app.

let storage: () => Storage = () => localStorage;

export function setDemoStorage(enabled: boolean) {
  storage = enabled ? () => sessionStorage : () => localStorage;
}

let scope = '';

/** Keys used before accounts existed: they belonged to the owner. */
const LEGACY_KEYS = ['spotter.outbox', 'spotter.active-workout', 'spotter.rest-ends-at', 'spotter.programs'];

/** Scopes the keys to a user (null: no scope, as in demo mode). */
export function setStorageScope(userId: number | null, isOwner = false) {
  scope = userId === null ? '' : `u${userId}.`;
  if (userId !== null && isOwner) adoptLegacyData();
}

const scoped = (key: string) => (scope ? key.replace(/^spotter\./, `spotter.${scope}`) : key);

/** Moves the owner's data saved before accounts existed under the owner's scope, once. */
function adoptLegacyData() {
  try {
    for (const key of LEGACY_KEYS) {
      const value = localStorage.getItem(key);
      if (value === null) continue;
      if (localStorage.getItem(scoped(key)) === null) localStorage.setItem(scoped(key), value);
      localStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable: nothing to move.
  }
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = storage().getItem(scoped(key));
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) storage().removeItem(scoped(key));
    else storage().setItem(scoped(key), JSON.stringify(value));
  } catch {
    // Nothing to do: the data stays in memory for this visit.
  }
}
