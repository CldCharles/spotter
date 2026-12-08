import { describe, expect, it } from 'vitest';
import { guessEquipment, guessMuscle, matchExercise, programsFrom, toWorkoutInputs } from '../src/web/import/convert';
import { parseCsv, parseStrongExport, StrongFormatError, toKg, UNNAMED_WORKOUT, workoutId } from '../src/web/import/strong';

const PINNED_UNNAMED_ID = '66e6af5d-f4d2-5650-a866-c3143cadc50d';
import { workoutInputSchema } from '../src/shared/schemas';

// A small, made-up export in the current Strong layout (no real person's data).
const RECENT = [
  'Date,Timezone,Workout,Workout Duration (s),Group,Exercise,Set,Weight (kg),Reps,RPE,Distance (m),Duration (s),Rest Timer (s),Workout Notes,Exercise Notes',
  '2026-03-02 19:00:00,Asia/Seoul (+09:00),Push,3600,,Bench Press (Barbell),1,60,10,,,,120,,',
  '2026-03-02 19:00:00,Asia/Seoul (+09:00),Push,3600,,Bench Press (Barbell),2,60,8,,,,120,,',
  '2026-03-02 19:00:00,Asia/Seoul (+09:00),Push,3600,,Bench Press (Barbell),F,60,6,,,,120,,',
  '2026-03-02 19:00:00,Asia/Seoul (+09:00),Push,3600,,Oiseau Assis,1,8,15,,,,,,"Note avec, une virgule et des ""guillemets"""',
  '2026-03-02 19:00:00,Asia/Seoul (+09:00),Push,3600,,Running,1,0,0,,2000,600,,,',
  '2026-03-05 08:30:00,Europe/Paris (+02:00),Push,1800,,Bench Press (Barbell),1,62.5,10,,,,,,',
  '2026-03-05 08:30:00,Europe/Paris (+02:00),Push,1800,,Chin Up (Assisted),1,-30,8,,,,,,',
  '2026-03-05 08:30:00,Europe/Paris (+02:00),Push,1800,,Empty Move,1,0,0,,,,,,',
].join('\n');

// The older layout: separator ";", duration as text, unit not in the header.
const OLDER = [
  'Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE',
  '2021-06-01 18:00:00;Legs;1h 5m;Squat (Barbell);1;225;5;;;;;',
].join('\n');

describe('Strong export', () => {
  it('reads quoted CSV fields with separators, quotes and line breaks', () => {
    expect(parseCsv('a,"b, ""c""\nd",e\n1,2,3', ',')).toEqual([['a', 'b, "c"\nd', 'e'], ['1', '2', '3']]);
  });

  it('groups the sets into workouts and exercises, at the exact time of their time zone', () => {
    const data = parseStrongExport(RECENT);
    expect(data.unit).toBe('kg');
    expect(data.workouts).toHaveLength(2);
    const [first, second] = data.workouts;
    expect(first!.startedAt).toBe('2026-03-02T10:00:00.000Z');
    expect(first!.finishedAt).toBe('2026-03-02T11:00:00.000Z');
    expect(first!.exercises.map(e => [e.name, e.sets.length, e.restSeconds])).toEqual([['Bench Press (Barbell)', 3, 120], ['Oiseau Assis', 1, null]]);
    expect(second!.startedAt).toBe('2026-03-05T06:30:00.000Z');
    // The run (distance, no reps) and empty sets are not lifting sets.
    expect(data.exercises.has('Running')).toBe(false);
    expect(data.exercises.has('Empty Move')).toBe(false);
    // An assisted machine's help (negative load) counts as bodyweight.
    expect(second!.exercises[1]!.sets).toEqual([{ weight: 0, reps: 8 }]);
  });

  it('reads the older layout and converts pounds', () => {
    const data = parseStrongExport(OLDER);
    expect(data.unit).toBeNull();
    expect(data.workouts[0]!.finishedAt).toBe(new Date(Date.parse(data.workouts[0]!.startedAt) + 65 * 60_000).toISOString());
    expect(toKg(225, 'lbs')).toBe(102);
  });

  it('refuses a file that is not a Strong export', () => {
    expect(() => parseStrongExport('nom,prénom\nLéa,Martin')).toThrow(StrongFormatError);
    try {
      parseStrongExport('nom,prénom\nLéa,Martin');
    } catch (error) {
      expect((error as StrongFormatError).reason).toBe('not-strong');
    }
  });

  it('keeps the id of a workout without a name, whatever the language of the app', async () => {
    // Pinned: changing UNNAMED_WORKOUT would duplicate every unnamed workout on the next import.
    expect(UNNAMED_WORKOUT).toBe('Séance');
    const id = await workoutId({ name: UNNAMED_WORKOUT, startedAt: '2024-03-01T18:30:00.000Z' });
    expect(id).toBe(PINNED_UNNAMED_ID);
  });

  it('gives the same id to the same workout, so a second import replaces instead of duplicating', async () => {
    const [workout] = parseStrongExport(RECENT).workouts;
    expect(await workoutId(workout!)).toBe(await workoutId({ ...workout! }));
    expect(await workoutId(workout!)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('conversion to Spotter', () => {
  it('matches Strong names to the catalog, then to the user’s own exercises', () => {
    const custom = [{ id: 'custom-1', name: 'oiseau assis', muscle: 'shoulders' as const, equipment: 'dumbbell' as const, pattern: null }];
    expect(matchExercise('Bench Press (Barbell)', [])).toBe('barbell-bench-press');
    expect(matchExercise('Oiseau Assis', custom)).toBe('custom-1');
    expect(matchExercise('Mystery Move', custom)).toBeNull();
  });

  it('guesses the equipment and muscle of an unknown exercise', () => {
    expect(guessEquipment('Zottman Curl (Dumbbell)')).toBe('dumbbell');
    expect(guessEquipment('Oiseau Assis')).toBe('other');
    expect(guessMuscle('Zottman Curl (Dumbbell)')).toBe('arms');
    expect(guessMuscle('Oiseau Assis')).toBe('shoulders');
  });

  it('builds workouts the server accepts, and programs from repeated workout names', () => {
    const data = parseStrongExport(RECENT);
    const ids = new Map([['Bench Press (Barbell)', 'barbell-bench-press'], ['Oiseau Assis', 'dumbbell-lateral-raise'], ['Chin Up (Assisted)', 'g-assisted-pull-up']]);
    const converted = toWorkoutInputs(data, 'kg', ids);
    expect(converted).toHaveLength(2);
    for (const { input } of converted) expect(workoutInputSchema.safeParse(input).success).toBe(true);
    expect(converted[0]!.input.exercises[0]!.plan).toEqual({ exerciseId: 'barbell-bench-press', sets: 3, repsMin: 6, repsMax: 10, restSeconds: 120 });
    expect(programsFrom(converted, 2)).toEqual([{ name: 'Push', exercises: converted[1]!.input.exercises.map(exercise => exercise.plan) }]);
  });

  it('keeps every set done but plans 10 sets at most, as the server allows', () => {
    const rows = Array.from({ length: 12 }, (_, i) => `2026-03-09 19:00:00,Asia/Seoul (+09:00),Volume,3600,,Bench Press (Barbell),${i + 1},50,10,,,,,,`);
    const data = parseStrongExport([RECENT.split('\n')[0], ...rows].join('\n'));
    const [converted] = toWorkoutInputs(data, 'kg', new Map([['Bench Press (Barbell)', 'barbell-bench-press']]));
    expect(converted!.input.exercises[0]!.sets).toHaveLength(12);
    expect(converted!.input.exercises[0]!.plan.sets).toBe(10);
    expect(workoutInputSchema.safeParse(converted!.input).success).toBe(true);
  });
});
