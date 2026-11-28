import { Router } from 'express';
import { z } from 'zod';
import { bodyProfileSchema, measurementInputSchema } from '../../shared/schemas.js';
import type { BodyRepository } from './repository.js';

const idParam = z.object({ id: z.uuid() });

export function bodyRoutes(repository: BodyRepository) {
  const router = Router();

  router.get('/body', (_request, response) => {
    response.json(repository.read());
  });

  router.put('/body/profile', (request, response) => {
    response.json(repository.saveProfile(bodyProfileSchema.parse(request.body)));
  });

  router.put('/body/measurements/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    response.json(repository.saveMeasurement(id, measurementInputSchema.parse(request.body)));
  });

  router.delete('/body/measurements/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    response.status(repository.deleteMeasurement(id) ? 204 : 404).end();
  });

  return router;
}
