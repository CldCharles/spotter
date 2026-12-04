import type { Db } from '../database.js';
import type { BodyData, BodyProfile, Measurement, MeasurementInput } from '../../shared/schemas.js';

// Body profile (height, birth date: one row) and dated measurements (weight, body fat, waist).

interface MeasurementRow {
  id: string;
  date: string;
  weight_kg: number;
  body_fat_percent: number | null;
  waist_cm: number | null;
}

const toMeasurement = (row: MeasurementRow): Measurement => ({
  id: row.id,
  date: row.date,
  weightKg: row.weight_kg,
  bodyFatPercent: row.body_fat_percent,
  waistCm: row.waist_cm,
});

// Every query is limited to one user, like the training data.

export function createBodyRepository(db: Db) {
  return {
    read(userId: number): BodyData {
      const profile = db.prepare('SELECT height_cm, birth_date FROM body_profile WHERE user_id = ?').get(userId) as
        { height_cm: number | null; birth_date: string | null } | undefined;
      const rows = db.prepare('SELECT * FROM body_measurements WHERE user_id = ? ORDER BY date DESC, rowid DESC').all(userId) as MeasurementRow[];
      return {
        profile: { heightCm: profile?.height_cm ?? null, birthDate: profile?.birth_date ?? null },
        measurements: rows.map(toMeasurement),
      };
    },

    saveProfile(userId: number, profile: BodyProfile): BodyProfile {
      db.prepare('INSERT OR REPLACE INTO body_profile (user_id, height_cm, birth_date) VALUES (?, ?, ?)')
        .run(userId, profile.heightCm, profile.birthDate);
      return profile;
    },

    /** Creates the measurement or replaces the user's own (retries are harmless); null if the id is someone else's. */
    saveMeasurement(userId: number, id: string, input: MeasurementInput): Measurement | null {
      const { changes } = db.prepare(
        `INSERT INTO body_measurements (id, user_id, date, weight_kg, body_fat_percent, waist_cm) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET date = excluded.date, weight_kg = excluded.weight_kg,
           body_fat_percent = excluded.body_fat_percent, waist_cm = excluded.waist_cm
         WHERE body_measurements.user_id = excluded.user_id`,
      ).run(id, userId, input.date, input.weightKg, input.bodyFatPercent, input.waistCm);
      return changes > 0 ? { id, ...input } : null;
    },

    deleteMeasurement(userId: number, id: string): boolean {
      return db.prepare('DELETE FROM body_measurements WHERE id = ? AND user_id = ?').run(id, userId).changes > 0;
    },
  };
}

export type BodyRepository = ReturnType<typeof createBodyRepository>;
