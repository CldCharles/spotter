import { expect, it } from 'vitest';
import { CATALOG, catalogFor, findExercise } from '../src/shared/catalog';
import { machineImage } from '../src/shared/machine-images';

it('gives every exercise a unique id', () => {
  expect(new Set(CATALOG.map(exercise => exercise.id)).size).toBe(CATALOG.length);
  expect(findExercise('hs-iso-row')?.machine).toBe('Hammer Strength');
});

it('has a photo for every machine and none for bodyweight exercises', () => {
  for (const exercise of CATALOG) {
    if (exercise.equipment === 'bodyweight') expect(machineImage(exercise.id)).toBeUndefined();
    else if (exercise.machine) expect(machineImage(exercise.id), exercise.id).toMatch(/^https:\/\//);
  }
});

it('gives each Strong name to a single exercise, so an import is never ambiguous', () => {
  const names = CATALOG.flatMap(exercise => exercise.strong ?? []);
  expect(new Set(names).size).toBe(names.length);
});

it('offers a gym’s machines to its members only', () => {
  expect(catalogFor(null).some(exercise => exercise.gym)).toBe(false);
  expect(catalogFor('gymbox-sinchon-1').some(exercise => exercise.id === 'hs-iso-row')).toBe(true);
  expect(catalogFor(null).length).toBeGreaterThan(60);
});
