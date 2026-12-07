import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { AuthError, type AuthService } from './auth/service.js';
import { accountRoutes, authRoutes, requireSameOrigin, requireUser } from './auth/routes.js';
import type { TrainingRepository } from './training/repository.js';
import { trainingRoutes } from './training/routes.js';
import type { BodyRepository } from './body/repository.js';
import { bodyRoutes } from './body/routes.js';
import type { ExerciseRepository } from './exercises/repository.js';
import { exerciseRoutes } from './exercises/routes.js';
import type { TicketRepository } from './tickets/repository.js';
import { reviewRoutes, ticketRoutes } from './tickets/routes.js';
import type { Config } from './config.js';
import type { GoogleClient } from './auth/google.js';
import { MACHINE_IMAGE_ORIGINS } from '../shared/machine-images.js';

interface Dependencies {
  config: Config;
  auth: AuthService;
  training: TrainingRepository;
  body: BodyRepository;
  exercises: ExerciseRepository;
  tickets: TicketRepository;
  /** Sign-in with Google, when configured. */
  google?: GoogleClient | null;
  /** Built front-end (dist/web), served in production. */
  webDirectory?: string;
}

export function createApp({ config, auth, training, body, exercises, tickets, google = null, webDirectory }: Dependencies) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback'); // Caddy runs on the same machine
  app.use(helmet({
    strictTransportSecurity: config.production ? undefined : false,
    // Machine photos are shown from Gymbox's servers; everything else comes from this site.
    contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', ...MACHINE_IMAGE_ORIGINS] } },
  }));

  // API: JSON only, same-origin writes only, everything except login needs a session.
  app.use('/api', express.json({ limit: '200kb' }), requireSameOrigin(config.publicOrigin));
  app.use('/api', (_request, response, next) => { response.set('Cache-Control', 'no-store'); next(); });
  app.get('/api/health', (_request, response) => { response.json({ status: 'ok' }); });
  app.use('/api/auth', authRoutes(auth, config.production, google));
  app.use('/api', requireUser(auth, config.production), accountRoutes(auth, config.production, google), trainingRoutes(training, exercises), bodyRoutes(body), exerciseRoutes(exercises),
    ticketRoutes(tickets), reviewRoutes(tickets));
  app.use('/api', (_request, response) => { response.status(404).json({ error: 'NOT_FOUND' }); });

  if (webDirectory) serveWeb(app, webDirectory);
  app.use(handleError);
  return app;
}

function serveWeb(app: express.Express, directory: string) {
  app.use(express.static(directory, {
    index: false,
    setHeaders(response, path) {
      // Hashed assets never change; the service worker must always be fresh.
      const immutable = path.includes('/assets/');
      response.set('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  }));
  // Single-page app: every other URL gets index.html and the router takes over.
  app.get('/{*path}', (_request, response) => {
    response.set('Cache-Control', 'no-cache').sendFile('index.html', { root: directory });
  });
}

function handleError(error: unknown, _request: Request, response: Response, _next: NextFunction) {
  if (error instanceof AuthError) {
    if (error.code === 'RATE_LIMITED') response.set('Retry-After', '900');
    response.status(error.status).json({ error: error.code });
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({ error: 'INVALID_INPUT', fields: error.issues.map(issue => issue.path.join('.')) });
    return;
  }
  const type = error && typeof error === 'object' && 'type' in error ? error.type : undefined;
  if (type === 'entity.too.large') { response.status(413).json({ error: 'PAYLOAD_TOO_LARGE' }); return; }
  if (type === 'entity.parse.failed') { response.status(400).json({ error: 'INVALID_JSON' }); return; }
  console.error(error);
  response.status(500).json({ error: 'INTERNAL_ERROR' });
}
