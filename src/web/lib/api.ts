import type { LastPerformance, Program, ProgramInput, Workout, WorkoutInput } from '../../shared/schemas';

// Thin client for the Spotter API. Every call sends the session cookie automatically
// (same origin) and turns a non-2xx response into an ApiError carrying the server code.
// A weak signal in the gym must not freeze the app: every call gives up after 8 seconds.

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(response.status, payload.error ?? 'UNKNOWN');
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const api = {
  me: () => request<{ username: string }>('GET', '/auth/me'),
  login: (username: string, password: string) => request<void>('POST', '/auth/login', { username, password }),
  logout: () => request<void>('POST', '/auth/logout'),

  programs: () => request<Program[]>('GET', '/programs'),
  saveProgram: (id: string, program: ProgramInput) => request<Program>('PUT', `/programs/${id}`, program),
  deleteProgram: (id: string) => request<void>('DELETE', `/programs/${id}`),

  workouts: () => request<Workout[]>('GET', '/workouts'),
  lastPerformances: () => request<Record<string, LastPerformance>>('GET', '/workouts/last-performances'),
  saveWorkout: (id: string, workout: WorkoutInput) => request<Workout>('PUT', `/workouts/${id}`, workout),
  deleteWorkout: (id: string) => request<void>('DELETE', `/workouts/${id}`),
};
