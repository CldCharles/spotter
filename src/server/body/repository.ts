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

export function createBodyRepository(db: Db) {
  return {
    read(): BodyData {
      const profile = db.prepare('SELECT height_cm, birth_date FROM body_profile').get() as
        { height_cm: number | null; birth_date: string | null } | undefined;
      const rows = db.prepare('SELECT * FROM body_measurements ORDER BY date DESC, rowid DESC').all() as MeasurementRow[];
      return {
        profile: { heightCm: profile?.height_cm ?? null, birthDate: profile?.birth_date ?? null },
        measurements: rows.map(toMeasurement),
      };
    },

    saveProfile(profile: BodyProfile): BodyProfile {
      db.prepare('INSERT OR REPLACE INTO body_profile (id, height_cm, birth_date) VALUES (1, ?, ?)')
        .run(profile.heightCm, profile.birthDate);
      return profile;
    },

    /** Creates the measurement, or replaces it if the id exists (retries are harmless). */
    saveMeasurement(id: string, input: MeasurementInput): Measurement {
      db.prepare(
        `INSERT OR REPLACE INTO body_measurements (id, date, weight_kg, body_fat_percent, waist_cm)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(id, input.date, input.weightKg, input.bodyFatPercent, input.waistCm);
      return { id, ...input };
    },

    deleteMeasurement(id: string): boolean {
      return db.prepare('DELETE FROM body_measurements WHERE id = ?').run(id).changes > 0;
    },
  };
}

export type BodyRepository = ReturnType<typeof createBodyRepository>;
