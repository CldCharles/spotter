import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { decisionSchema, ticketIdSchema, ticketInputSchema } from '../../shared/tickets.js';
import { currentUser } from '../auth/routes.js';
import { AuthError } from '../auth/service.js';
import type { TicketRepository } from './repository.js';

const idParam = z.object({ id: ticketIdSchema });

/** A user's own tickets: send one, list them. */
export function ticketRoutes(tickets: TicketRepository) {
  const router = Router();

  router.put('/tickets/:id', (request, response) => {
    const { id } = idParam.parse(request.params);
    const result = tickets.create(currentUser(response).id, id, ticketInputSchema.parse(request.body));
    if (result === 'limit') response.status(429).json({ error: 'TICKET_LIMIT' });
    else if (result === 'conflict') response.status(404).json({ error: 'NOT_FOUND' }); // someone else's id
    else response.status(result === 'created' ? 201 : 200).json({ id });
  });

  router.get('/tickets', (_request, response) => {
    response.json(tickets.mine(currentUser(response).id));
  });

  return router;
}

/** The owner's review queue. Anyone else gets 403. */
export function reviewRoutes(tickets: TicketRepository) {
  const router = Router();
  router.use('/review', requireOwner);

  router.get('/review/tickets', (_request, response) => {
    response.json(tickets.review());
  });

  router.post('/review/tickets/:id/decision', (request, response) => {
    const { id } = idParam.parse(request.params);
    const result = tickets.decide(id, decisionSchema.parse(request.body));
    if (result === 'decided') response.status(204).end();
    else if (result === 'not_allowed') response.status(409).json({ error: 'INVALID_TRANSITION' });
    else response.status(404).json({ error: 'NOT_FOUND' });
  });

  return router;
}

function requireOwner(_request: Request, response: Response, next: NextFunction) {
  if (!currentUser(response).isOwner) throw new AuthError('FORBIDDEN', 403);
  next();
}
