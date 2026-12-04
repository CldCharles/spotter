import type { Db } from '../database.js';
import type { CustomExercise, CustomExerciseInput } from '../../shared/schemas.js';

// Exercises created by a user (an exercise missing from the catalog, or imported from Strong).
// Like everything else, each one belongs to a single user.

interface Row {
  id: string;
  name: string;
  muscle: CustomExercise['muscle'];
  equipment: CustomExercise['equipment'];
  pattern: CustomExercise['pattern'];
}

const toExercise = ({ id, name, muscle, equipment, pattern }: Row): CustomExercise => ({ id, name, muscle, equipment, pattern });

export function createExerciseRepository(db: Db) {
  return {
    list(userId: number): CustomExercise[] {
      const rows = db.prepare('SELECT * FROM custom_exercises WHERE user_id = ? ORDER BY name COLLATE NOCASE').all(userId) as Row[];
      return rows.map(toExercise);
    },

    /** Creates or updates the user's own exercise; null if the id belongs to someone else. */
    save(userId: number, id: string, input: CustomExerciseInput): CustomExercise | null {
      const { changes } = db.prepare(
        `INSERT INTO custom_exercises (id, user_id, name, muscle, equipment, pattern, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name, muscle = excluded.muscle, equipment = excluded.equipment, pattern = excluded.pattern
         WHERE custom_exercises.user_id = excluded.user_id`,
      ).run(id, userId, input.name, input.muscle, input.equipment, input.pattern, new Date().toISOString());
      return changes > 0 ? { id, ...input } : null;
    },

    /** True when every id is one of the user's own exercises. */
    allOwned(userId: number, ids: string[]): boolean {
      const unique = [...new Set(ids)];
      if (unique.length === 0) return true;
      const { count } = db.prepare(
        `SELECT count(*) AS count FROM custom_exercises WHERE user_id = ? AND id IN (${unique.map(() => '?').join(', ')})`,
      ).get(userId, ...unique) as { count: number };
      return count === unique.length;
    },

    /** Whether a program or workout of the user still uses the exercise. */
    inUse(userId: number, id: string): boolean {
      const pattern = `%"exerciseId":"${id}"%`;
      return db.prepare(
        'SELECT 1 FROM programs WHERE user_id = ? AND exercises LIKE ? UNION ALL SELECT 1 FROM workouts WHERE user_id = ? AND exercises LIKE ? LIMIT 1',
      ).get(userId, pattern, userId, pattern) !== undefined;
    },

    delete(userId: number, id: string): boolean {
      return db.prepare('DELETE FROM custom_exercises WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
    },
  };
}

export type ExerciseRepository = ReturnType<typeof createExerciseRepository>;
