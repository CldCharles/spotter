import type { Exercise, Pattern } from '../../shared/catalog';

/** A catalog or custom exercise, as screens use it. */
export interface ExerciseInfo extends Omit<Exercise, 'pattern'> {
  pattern: Pattern | null;
  custom?: true;
}
