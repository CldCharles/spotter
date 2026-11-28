import { expect, it } from 'vitest';
import { CATALOG, findExercise } from '../src/shared/catalog';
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
