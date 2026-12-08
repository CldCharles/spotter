import type { BodyData, CustomExercise, PlannedExercise, Program, Workout } from '../../shared/schemas';
import type { GymId } from '../../shared/catalog';
import { localDateKey } from '../../shared/stats';
import { messages } from '../i18n/i18n';
import type { Messages } from '../i18n/messages';

// Fictional data for the demo: three programs with real machines from the gym, six weeks of
// workouts with a steady progression, and a few body measurements. Dates are relative to
// today, so the calendar and the stats always look alive.

export interface DemoData {
  gym: GymId | null;
  exercises: CustomExercise[];
  programs: Program[];
  workouts: Workout[];
  body: BodyData;
}

const plan = (exerciseId: string, sets: number, repsMin: number, repsMax: number, restSeconds: number): PlannedExercise =>
  ({ exerciseId, sets, repsMin, repsMax, restSeconds });

/** Programs of the demo; `name` is a key of t.demo.programs, written in the guest's language. */
const PROGRAMS: (Omit<Program, 'updatedAt' | 'name'> & { name: keyof Messages['demo']['programs'] })[] = [
  {
    id: 'd0000000-0000-4000-8000-000000000001',
    name: 'push',
    exercises: [
      plan('hs-iso-bench-press', 4, 6, 8, 180),
      plan('dumbbell-shoulder-press', 3, 8, 10, 150),
      plan('cable-lateral-raise', 3, 10, 12, 90),
      plan('cable-triceps-pushdown', 3, 10, 12, 90),
    ],
  },
  {
    id: 'd0000000-0000-4000-8000-000000000002',
    name: 'pull',
    exercises: [
      plan('pull-up', 4, 6, 10, 150),
      plan('hs-iso-row', 3, 8, 10, 120),
      plan('lf-lat-pulldown', 3, 10, 12, 120),
      plan('dumbbell-hammer-curl', 3, 10, 12, 90),
    ],
  },
  {
    id: 'd0000000-0000-4000-8000-000000000003',
    name: 'legs',
    exercises: [
      plan('barbell-squat', 4, 6, 8, 180),
      plan('hs-linear-leg-press', 3, 10, 12, 150),
      plan('lf-seated-leg-curl', 3, 10, 12, 120),
      plan('smith-calf-raise', 3, 10, 12, 90),
    ],
  },
];

/** Starting load of each exercise; it goes up a little every week. */
const START_LOAD: Record<string, [kg: number, weeklyGain: number]> = {
  'hs-iso-bench-press': [60, 2.5], 'dumbbell-shoulder-press': [16, 1], 'cable-lateral-raise': [10, 0.5],
  'cable-triceps-pushdown': [25, 1], 'pull-up': [0, 0], 'hs-iso-row': [50, 2.5], 'lf-lat-pulldown': [45, 2.5],
  'dumbbell-hammer-curl': [12, 0.5], 'barbell-squat': [70, 2.5], 'hs-linear-leg-press': [120, 5],
  'lf-seated-leg-curl': [35, 2.5], 'smith-calf-raise': [40, 2.5],
};

export function createDemoData(today = new Date()): DemoData {
  const updatedAt = today.toISOString();
  const names = messages().demo.programs;
  const programs: Program[] = PROGRAMS.map(program => ({ ...program, name: names[program.name], updatedAt }));
  const workouts: Workout[] = [];

  // Monday push, Wednesday pull, Friday legs, over the last six weeks (only days already past).
  for (let week = 5; week >= 0; week--) {
    programs.forEach((program, index) => {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - week * 7 + index * 2, 19, 0);
      if (day >= today) return;
      const progress = 5 - week;
      workouts.push({
        id: `d1000000-0000-4000-8000-${String(workouts.length).padStart(12, '0')}`,
        programId: program.id,
        programName: program.name,
        startedAt: new Date(day.getTime() - 65 * 60 * 1000).toISOString(),
        finishedAt: day.toISOString(),
        exercises: program.exercises.map(p => {
          const [start, gain] = START_LOAD[p.exerciseId] ?? [20, 1];
          const weight = start + gain * progress;
          const reps = p.exerciseId === 'pull-up' ? 6 + progress : p.repsMax - (progress % 2);
          return { plan: p, sets: Array.from({ length: p.sets }, (_, i) => ({ weight, reps: Math.max(p.repsMin, reps - i) })) };
        }),
      });
    });
  }

  const measurement = (daysAgo: number, weightKg: number, bodyFatPercent: number | null, index: number) => ({
    id: `d2000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    date: localDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo)),
    weightKg,
    bodyFatPercent,
    waistCm: null,
  });

  return {
    gym: 'gymbox-sinchon-1',
    exercises: [],
    programs,
    workouts,
    body: {
      profile: { heightCm: 176, birthDate: '1995-05-20' },
      measurements: [measurement(2, 74.6, 15.1, 0), measurement(16, 75.2, null, 1), measurement(30, 75.9, 16.2, 2), measurement(44, 76.4, null, 3)],
    },
  };
}
