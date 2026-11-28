import type { Db } from '../database.js';
import type { LastPerformance, Program, ProgramInput, Workout, WorkoutInput } from '../../shared/schemas.js';

// Programs and workouts are stored as rows whose exercise list is a JSON column: they are
// always read and written whole, so splitting them into more tables would add no value.

interface ProgramRow {
  id: string;
  name: string;
  exercises: string;
  updated_at: string;
}

interface WorkoutRow {
  id: string;
  program_id: string | null;
  program_name: string;
  started_at: string;
  finished_at: string;
  exercises: string;
}

const toProgram = (row: ProgramRow): Program => ({
  id: row.id,
  name: row.name,
  exercises: JSON.parse(row.exercises),
  updatedAt: row.updated_at,
});

const toWorkout = (row: WorkoutRow): Workout => ({
  id: row.id,
  programId: row.program_id,
  programName: row.program_name,
  startedAt: row.started_at,
  finishedAt: row.finished_at,
  exercises: JSON.parse(row.exercises),
});

export function createTrainingRepository(db: Db) {
  function listWorkouts(limit: number): Workout[] {
    const rows = db.prepare('SELECT * FROM workouts ORDER BY finished_at DESC LIMIT ?').all(limit) as WorkoutRow[];
    return rows.map(toWorkout);
  }

  return {
    listWorkouts,

    listPrograms(): Program[] {
      const rows = db.prepare('SELECT * FROM programs ORDER BY name COLLATE NOCASE').all() as ProgramRow[];
      return rows.map(toProgram);
    },

    /** Creates the program, or replaces it if the id exists. */
    saveProgram(id: string, input: ProgramInput): Program {
      const updatedAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO programs (id, name, exercises, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name, exercises = excluded.exercises, updated_at = excluded.updated_at`,
      ).run(id, input.name, JSON.stringify(input.exercises), updatedAt);
      return { id, ...input, updatedAt };
    },

    deleteProgram(id: string): boolean {
      return db.prepare('DELETE FROM programs WHERE id = ?').run(id).changes > 0;
    },

    /**
     * Saves a finished workout. The app retries until it gets an answer, so saving the
     * same id twice must not create a duplicate: the second save replaces the first.
     */
    saveWorkout(id: string, input: WorkoutInput): Workout {
      db.prepare(
        `INSERT OR REPLACE INTO workouts (id, program_id, program_name, started_at, finished_at, exercises)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(id, input.programId, input.programName, input.startedAt, input.finishedAt, JSON.stringify(input.exercises));
      return { id, ...input };
    },

    deleteWorkout(id: string): boolean {
      return db.prepare('DELETE FROM workouts WHERE id = ?').run(id).changes > 0;
    },

    /** For each exercise, the sets done the last time it was trained. */
    lastPerformances(): Record<string, LastPerformance> {
      const result: Record<string, LastPerformance> = {};
      // Most recent first: the first workout seen for an exercise is its latest one.
      for (const workout of listWorkouts(200)) {
        for (const { plan, sets } of workout.exercises) {
          if (!result[plan.exerciseId] && sets.length > 0) {
            result[plan.exerciseId] = { date: workout.finishedAt, sets };
          }
        }
      }
      return result;
    },
  };
}

export type TrainingRepository = ReturnType<typeof createTrainingRepository>;
