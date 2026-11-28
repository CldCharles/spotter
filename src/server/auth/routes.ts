import { Router, type NextFunction, type Request, type Response } from 'express';
import { parseCookie } from 'cookie';
import { loginSchema } from '../../shared/schemas.js';
import { SESSION_DAYS, type AuthService } from './service.js';

const COOKIE = 'spotter_session';

const sessionToken = (request: Request) => parseCookie(request.headers.cookie ?? '')[COOKIE];

export function authRoutes(auth: AuthService, secureCookie: boolean) {
  const router = Router();

  router.post('/login', async (request, response) => {
    const { username, password } = loginSchema.parse(request.body);
    const token = await auth.login(username, password, request.ip ?? 'unknown');
    response.cookie(COOKIE, token, {
      httpOnly: true, // unreadable from JavaScript
      secure: secureCookie, // HTTPS only in production
      sameSite: 'strict', // never sent by requests coming from another site
      path: '/api',
      maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    });
    response.status(204).end();
  });

  router.post('/logout', (request, response) => {
    auth.logout(sessionToken(request));
    response.clearCookie(COOKIE, { path: '/api' }).status(204).end();
  });

  router.get('/me', requireUser(auth), (_request, response) => {
    response.json({ username: response.locals.username });
  });

  return router;
}

/** Lets the request through only with a valid session cookie. */
export function requireUser(auth: AuthService) {
  return (request: Request, response: Response, next: NextFunction) => {
    const username = auth.userFor(sessionToken(request));
    if (!username) {
      response.status(401).json({ error: 'UNAUTHENTICATED' });
      return;
    }
    response.locals.username = username;
    next();
  };
}

/**
 * Refuses writes sent from another site (CSRF). Browsers always send the Origin header
 * with POST, PUT and DELETE requests made by fetch.
 */
export function requireSameOrigin(publicOrigin: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    const safeMethod = request.method === 'GET' || request.method === 'HEAD';
    if (!safeMethod && request.headers.origin !== publicOrigin) {
      response.status(403).json({ error: 'FORBIDDEN_ORIGIN' });
      return;
    }
    next();
  };
}
