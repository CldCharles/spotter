import type {
  BodyData, BodyProfile, CurrentUser, CustomExercise, CustomExerciseInput, LastPerformance, Measurement, MeasurementInput, Program, ProgramInput, Seats,
  Workout, WorkoutInput,
} from '../../shared/schemas';
import type { GymId } from '../../shared/catalog';
import type { Decision, MyTicket, ReviewTicket, TicketInput } from '../../shared/tickets';
import { messages } from '../i18n/i18n';

// Client for the Spotter API. Every call sends the session cookie automatically (same origin)
// and turns a non-2xx response into an ApiError carrying the server code. A weak signal in the
// gym must not freeze the app: every call gives up after 8 seconds.
//
// Screens use `api`, which forwards each call to the real server, or to the in-browser demo
// (src/web/demo) for guests: in demo mode, nothing ever reaches the server.

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

/** Fired when the server says the session is gone, so the app can show the login screen. */
export const SESSION_EXPIRED = 'spotter:session-expired';

/** A known server code, explained in the language in use; null for a code the app does not know. */
export function explainCode(code: string): string | null {
  const codes: Record<string, string> = messages().errors.codes;
  return Object.hasOwn(codes, code) ? codes[code]! : null;
}

/**
 * A short explanation of why a call failed, for the person using the app. The server only
 * sends codes ("NO_SEATS"): the text is chosen here, in the language in use.
 */
export function describeError(error: unknown): string {
  const { errors } = messages();
  if (!(error instanceof ApiError)) return errors.offline;
  if (error.code === 'DEMO_MODE') return errors.demo;
  const known = explainCode(error.code);
  if (known) return known;
  if (error.status === 401) return errors.sessionExpired;
  if (error.status >= 500) return errors.server(error.status);
  return errors.refused(error.status, error.code);
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // Safety net: in demo mode, no request may reach the server, even one started just before.
  if (current !== httpApi) throw new ApiError(0, 'DEMO_MODE');
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED));
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(response.status, payload.error ?? 'UNKNOWN');
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

const httpApi = {
  me: () => request<CurrentUser>('GET', '/auth/me'),
  login: (username: string, password: string) => request<void>('POST', '/auth/login', { username, password }),
  logout: () => request<void>('POST', '/auth/logout'),
  signup: (code: string, username: string, password: string) =>
    request<void>('POST', '/auth/signup', { code, username, password, consent: true }),
  seats: () => request<Seats>('GET', '/auth/seats'),
  authOptions: () => request<{ google: boolean }>('GET', '/auth/options'),
  /** Where to send the browser to sign in, or to create an account, with Google. */
  startGoogle: (input: { intent: 'login' } | { intent: 'signup'; code: string; username: string }) =>
    request<{ url: string }>('POST', '/auth/google/start', input.intent === 'signup' ? { ...input, consent: true } : input),

  changePassword: (current: string, next: string) => request<void>('PUT', '/account/password', { current, next }),
  /** Without password for an account created with Google, just confirmed with it. */
  deleteAccount: (password?: string) => request<void>('DELETE', '/account', password === undefined ? {} : { password }),
  startGoogleAccount: (input: { intent: 'link'; password: string } | { intent: 'confirm' }) =>
    request<{ url: string }>('POST', '/account/google/start', input),
  unlinkGoogle: () => request<CurrentUser>('DELETE', '/account/google'),
  createInvitation: () => request<{ code: string; seats: Seats }>('POST', '/account/invitations'),
  setGym: (gym: GymId | null) => request<CurrentUser>('PUT', '/account/gym', { gym }),

  customExercises: () => request<CustomExercise[]>('GET', '/exercises'),
  saveCustomExercise: (id: string, exercise: CustomExerciseInput) => request<CustomExercise>('PUT', `/exercises/${id}`, exercise),
  deleteCustomExercise: (id: string) => request<void>('DELETE', `/exercises/${id}`),

  programs: () => request<Program[]>('GET', '/programs'),
  saveProgram: (id: string, program: ProgramInput) => request<Program>('PUT', `/programs/${id}`, program),
  deleteProgram: (id: string) => request<void>('DELETE', `/programs/${id}`),

  workouts: () => request<Workout[]>('GET', '/workouts'),
  lastPerformances: () => request<Record<string, LastPerformance>>('GET', '/workouts/last-performances'),
  saveWorkout: (id: string, workout: WorkoutInput) => request<Workout>('PUT', `/workouts/${id}`, workout),
  deleteWorkout: (id: string) => request<void>('DELETE', `/workouts/${id}`),
  importWorkouts: (workouts: { id: string; workout: WorkoutInput }[]) => request<{ saved: number }>('POST', '/import/workouts', { workouts }),

  body: () => request<BodyData>('GET', '/body'),
  saveProfile: (profile: BodyProfile) => request<BodyProfile>('PUT', '/body/profile', profile),
  saveMeasurement: (id: string, measurement: MeasurementInput) => request<Measurement>('PUT', `/body/measurements/${id}`, measurement),
  deleteMeasurement: (id: string) => request<void>('DELETE', `/body/measurements/${id}`),

  sendTicket: (id: string, ticket: TicketInput) => request<{ id: string }>('PUT', `/tickets/${id}`, ticket),
  myTickets: () => request<MyTicket[]>('GET', '/tickets'),
  reviewTickets: () => request<ReviewTicket[]>('GET', '/review/tickets'),
  decideTicket: (id: string, decision: Decision) => request<void>('POST', `/review/tickets/${id}/decision`, decision),
};

export type Api = typeof httpApi;

let current: Api = httpApi;

/** Sends every call to the demo instead of the server (null: back to the server). */
export function setDemoApi(demo: Api | null) {
  current = demo ?? httpApi;
}

export const api: Api = new Proxy(httpApi, {
  get: (_target, key) => current[key as keyof Api],
});
