import { Router, type Response } from 'express';
import { z } from 'zod';
import { customExerciseInputSchema, customIdSchema } from '../../shared/schemas.js';
import { currentUser } from '../auth/routes.js';
import type { ExerciseRepository } from './repository.js';

const idParam = z.object({ id: customIdSchema });

export function exerciseRoutes(repository: ExerciseRepository) {
  const router = Router();
  const userId = (response: Response) => currentUser(response).id;

  router.get('/exercises', (_request, response) => {
    response.json(repository.list(userId(response)));
  });

  router.put('/exercises/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    const saved = repository.save(userId(response), id, customExerciseInputSchema.parse(request.body));
    if (saved) response.json(saved);
    else response.status(404).json({ error: 'NOT_FOUND' });
  });

  router.delete('/exercises/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    // Still in a program or in the history: deleting it would leave entries without a name.
    if (repository.inUse(userId(response), id)) {
      response.status(409).json({ error: 'EXERCISE_IN_USE' });
      return;
    }
    response.status(repository.delete(userId(response), id) ? 204 : 404).end();
  });

  return router;
}
