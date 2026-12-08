// Reads a workout export from the Strong app (CSV, one row per set) into workouts.
// Everything happens in the browser: the server only ever receives validated workouts.
//
// Two layouts exist. Recent versions: "Date, Timezone, Workout, Workout Duration (s), Group,
// Exercise, Set, Weight (kg), Reps, …" with the unit in the header. Older ones: "Date, Workout
// Name, Duration, Exercise Name, Set Order, Weight, Reps, …", sometimes separated by ";".

export type WeightUnit = 'kg' | 'lbs';

export interface StrongSet {
  weight: number;
  reps: number;
}

export interface StrongExercise {
  /** The exercise name in Strong, e.g. "Seated Row (Cable)". */
  name: string;
  sets: StrongSet[];
  /** Rest timer used in Strong, in seconds, if any. */
  restSeconds: number | null;
}

export interface StrongWorkout {
  name: string;
  startedAt: string;
  finishedAt: string;
  exercises: StrongExercise[];
}

export interface StrongExport {
  /** Unit read from the header; null when the file does not say (older exports). */
  unit: WeightUnit | null;
  workouts: StrongWorkout[];
  /** Strong exercise names, with how many sets each one has. */
  exercises: Map<string, number>;
}

/**
 * Name of a Strong workout without one. It is part of the workout's id (workoutId), so it never
 * changes with the language: the name shown is translated when converting (convert.ts).
 */
export const UNNAMED_WORKOUT = 'Séance';

/** Why a file cannot be read, as a reason the import screen explains in the language in use. */
export class StrongFormatError extends Error {
  constructor(readonly reason: 'empty' | 'not-strong' | 'bad-date' | 'no-workouts', readonly detail = '') {
    super(`Strong export: ${reason}${detail ? ` (${detail})` : ''}`);
  }
}

/** RFC 4180 CSV: quoted fields may contain the separator, quotes ("") and line breaks. */
export function parseCsv(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else field += char;
  }
  row.push(field);
  if (row.some(value => value !== '')) rows.push(row);
  return rows;
}

const LBS_TO_KG = 0.45359237;

/** "1h 5m" (older exports) or a number of seconds. */
function durationSeconds(value: string): number {
  if (/^\d+(\.\d+)?$/.test(value.trim())) return Number(value);
  const hours = Number(/(\d+)\s*h/.exec(value)?.[1] ?? 0);
  const minutes = Number(/(\d+)\s*m/.exec(value)?.[1] ?? 0);
  const seconds = Number(/(\d+)\s*s/.exec(value)?.[1] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

/** "2022-08-11 13:59:09" in "Asia/Seoul (+09:00)" → an exact instant (ISO, UTC). */
function toInstant(date: string, timezone: string): string {
  const offset = /\(([+-]\d{2}:\d{2})\)/.exec(timezone)?.[1];
  const local = date.trim().replace(' ', 'T');
  // Without an offset (older exports), the time is read in the phone's own time zone.
  const instant = new Date(offset ? `${local}${offset}` : local);
  if (Number.isNaN(instant.getTime())) throw new StrongFormatError('bad-date', date);
  return instant.toISOString();
}

export function parseStrongExport(text: string): StrongExport {
  const firstLine = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  const separator = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ''), separator);
  if (!header) throw new StrongFormatError('empty');

  const normalize = (title: string) => title.trim().toLowerCase();
  const exact = (...names: string[]) => header.findIndex(title => names.includes(normalize(title)));
  const prefix = (name: string) => header.findIndex(title => normalize(title).startsWith(name));
  // Exact names where needed: "Workout Duration (s)" is not the workout name, and "Duration (s)"
  // (timed sets) is not the workout duration ("Duration" in older exports).
  const at = {
    date: exact('date'),
    timezone: exact('timezone'),
    workout: exact('workout', 'workout name'),
    duration: exact('workout duration (s)', 'duration'),
    exercise: exact('exercise', 'exercise name'),
    weight: prefix('weight'),
    reps: exact('reps'),
    rest: prefix('rest timer'),
  };
  if (at.date < 0 || at.workout < 0 || at.exercise < 0 || at.weight < 0 || at.reps < 0) {
    throw new StrongFormatError('not-strong');
  }
  const weightTitle = header[at.weight]!.toLowerCase();
  const unit: WeightUnit | null = weightTitle.includes('lbs') ? 'lbs' : weightTitle.includes('kg') ? 'kg' : null;

  const workouts = new Map<string, StrongWorkout>();
  const exercises = new Map<string, number>();
  for (const row of rows) {
    const value = (index: number) => (index >= 0 ? (row[index] ?? '').trim() : '');
    const reps = Number(value(at.reps));
    const weight = Number(value(at.weight) || 0);
    const name = value(at.exercise);
    // Cardio and timed sets (distance, seconds) and empty sets have no reps: not part of a lifting log.
    if (!name || !Number.isFinite(reps) || reps <= 0 || !Number.isFinite(weight)) continue;

    const key = `${value(at.date)}|${value(at.workout)}`;
    let workout = workouts.get(key);
    if (!workout) {
      const startedAt = toInstant(value(at.date), value(at.timezone));
      const duration = durationSeconds(value(at.duration) || '0');
      workout = {
        name: value(at.workout) || UNNAMED_WORKOUT,
        startedAt,
        finishedAt: new Date(Date.parse(startedAt) + duration * 1000).toISOString(),
        exercises: [],
      };
      workouts.set(key, workout);
    }
    // Sets of one exercise follow each other; a new block starts when the exercise changes.
    let exercise = workout.exercises.at(-1);
    if (!exercise || exercise.name !== name) {
      exercise = { name, sets: [], restSeconds: null };
      workout.exercises.push(exercise);
    }
    // Strong writes the help of an assisted machine as a negative load (-30 kg): Spotter has no
    // negative loads, so these sets count as bodyweight with their reps.
    exercise.sets.push({ weight: Math.max(0, weight), reps: Math.round(reps) });
    const rest = Number(value(at.rest));
    if (rest > 0) exercise.restSeconds = rest;
    exercises.set(name, (exercises.get(name) ?? 0) + 1);
  }

  return {
    unit,
    workouts: [...workouts.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    exercises,
  };
}

/** Converts a load to kg, rounded to 0.5 kg for loads entered in pounds. */
export function toKg(weight: number, unit: WeightUnit): number {
  return unit === 'kg' ? weight : Math.round(weight * LBS_TO_KG * 2) / 2;
}

/**
 * A stable id for a Strong workout (same date and name → same id), shaped as a UUID: importing
 * the same file twice replaces the workouts instead of duplicating them.
 */
export async function workoutId(workout: Pick<StrongWorkout, 'name' | 'startedAt'>): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`strong|${workout.startedAt}|${workout.name}`)));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50; // version 5 style (name-based)
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = [...bytes.slice(0, 16)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
