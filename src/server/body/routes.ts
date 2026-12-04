import { Router, type Response } from 'express';
import { z } from 'zod';
import { bodyProfileSchema, measurementInputSchema } from '../../shared/schemas.js';
import { currentUser } from '../auth/routes.js';
import type { BodyRepository } from './repository.js';

const idParam = z.object({ id: z.uuid() });

export function bodyRoutes(repository: BodyRepository) {
  const router = Router();
  const userId = (response: Response) => currentUser(response).id;

  router.get('/body', (_request, response) => {
    response.json(repository.read(userId(response)));
  });

  router.put('/body/profile', (request, response) => {
    response.json(repository.saveProfile(userId(response), bodyProfileSchema.parse(request.body)));
  });

  router.put('/body/measurements/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    const saved = repository.saveMeasurement(userId(response), id, measurementInputSchema.parse(request.body));
    if (saved) response.json(saved);
    else response.status(404).json({ error: 'NOT_FOUND' });
  });

  router.delete('/body/measurements/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    response.status(repository.deleteMeasurement(userId(response), id) ? 204 : 404).end();
  });

  return router;
}
