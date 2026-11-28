import { expect, it } from 'vitest';
import { CATALOG, findExercise } from '../src/shared/catalog';

it('gives every exercise a unique id', () => {
  expect(new Set(CATALOG.map(exercise => exercise.id)).size).toBe(CATALOG.length);
  expect(findExercise('hs-iso-row')?.machine).toBe('Hammer Strength');
});
