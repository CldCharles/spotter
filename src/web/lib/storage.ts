// Data kept on the phone: localStorage normally, sessionStorage in demo mode, so a guest's
// data never mixes with the owner's and disappears when the tab is closed.
// Storage can be unavailable (private browsing, full storage): never let it crash the app.

let storage: () => Storage = () => localStorage;

export function setDemoStorage(enabled: boolean) {
  storage = enabled ? () => sessionStorage : () => localStorage;
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = storage().getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) storage().removeItem(key);
    else storage().setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do: the data stays in memory for this visit.
  }
}
