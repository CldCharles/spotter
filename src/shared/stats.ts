import type { LastPerformance, PerformedSet, Workout } from './schemas.js';

// Statistics computed from finished workouts and body measurements. Pure functions: the same
// input always gives the same output, which makes them simple to test.

/** "YYYY-MM-DD" in the phone's time zone (a 23:30 session belongs to that evening's day). */
export function localDateKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Estimated one-rep max (Epley formula): the load you could lift once, guessed from a set of
 * several reps. Comparing it across sessions shows progress even when reps and load change.
 */
export function estimatedOneRepMax({ weight, reps }: PerformedSet): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

/** Score of a set: estimated 1RM, or the reps for bodyweight work (no load). */
const setScore = (set: PerformedSet) => (set.weight > 0 ? estimatedOneRepMax(set) : set.reps);

function bestSet(sets: PerformedSet[]): PerformedSet | null {
  return sets.reduce<PerformedSet | null>((best, set) => (!best || setScore(set) > setScore(best) ? set : best), null);
}

export interface ProgressPoint {
  date: string;
  /** Estimated 1RM in kg, or reps for bodyweight exercises. */
  value: number;
  set: PerformedSet;
}

/** The best set of each workout that included the exercise, oldest first. */
export function exerciseProgress(workouts: Workout[], exerciseId: string): ProgressPoint[] {
  return workouts
    .flatMap(workout => {
      const sets = workout.exercises.filter(e => e.plan.exerciseId === exerciseId).flatMap(e => e.sets);
      const best = bestSet(sets);
      return best ? [{ date: workout.finishedAt, value: setScore(best), set: best }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface PersonalRecord extends ProgressPoint {
  exerciseId: string;
}

/** Best set ever for each exercise, most recent record first. */
export function personalRecords(workouts: Workout[]): PersonalRecord[] {
  const ids = new Set(workouts.flatMap(w => w.exercises.map(e => e.plan.exerciseId)));
  return [...ids]
    .flatMap(exerciseId => {
      const points = exerciseProgress(workouts, exerciseId);
      const best = points.reduce<ProgressPoint | null>((top, point) => (!top || point.value > top.value ? point : top), null);
      return best ? [{ exerciseId, ...best }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export interface WeekCount {
  /** Monday of the week, "YYYY-MM-DD". */
  weekStart: string;
  count: number;
}

/** Monday 00:00 of the week containing the date. */
export function startOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** Number of workouts in each of the last `weeks` weeks, oldest first, this week last. */
export function workoutsPerWeek(workouts: Workout[], weeks: number, today = new Date()): WeekCount[] {
  const thisWeek = startOfWeek(today);
  const result = Array.from({ length: weeks }, (_, index) => {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - 7 * (weeks - 1 - index));
    return { weekStart: localDateKey(start), count: 0 };
  });
  for (const workout of workouts) {
    const key = localDateKey(startOfWeek(new Date(workout.finishedAt)));
    const week = result.find(w => w.weekStart === key);
    if (week) week.count += 1;
  }
  return result;
}

/** Body mass index, one decimal. */
export function bodyMassIndex(weightKg: number, heightCm: number): number {
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}

/** Age in full years on the given day. */
export function ageOn(birthDate: string, today = new Date()): number {
  const [year, month, day] = birthDate.split('-').map(Number) as [number, number, number];
  const hadBirthday = today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

/** For each exercise, the sets done the last time it was trained (workouts in any order). */
export function lastPerformances(workouts: Workout[]): Record<string, LastPerformance> {
  const result: Record<string, LastPerformance> = {};
  const newestFirst = [...workouts].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  for (const workout of newestFirst) {
    for (const { plan, sets } of workout.exercises) {
      if (!result[plan.exerciseId] && sets.length > 0) result[plan.exerciseId] = { date: workout.finishedAt, sets };
    }
  }
  return result;
}
