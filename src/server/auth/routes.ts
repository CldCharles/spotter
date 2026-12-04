import { Router, type NextFunction, type Request, type Response } from 'express';
import { parseCookie } from 'cookie';
import { changePasswordSchema, deleteAccountSchema, gymSchema, loginSchema, signupSchema, type CurrentUser } from '../../shared/schemas.js';
import { AuthError, SESSION_DAYS, type AuthService } from './service.js';

const COOKIE = 'spotter_session';

const sessionToken = (request: Request) => parseCookie(request.headers.cookie ?? '')[COOKIE];

/** The signed-in user, set by requireUser. */
export const currentUser = (response: Response) => response.locals.user as CurrentUser;

export function authRoutes(auth: AuthService, secureCookie: boolean) {
  const router = Router();

  const startSession = (response: Response, token: string) => {
    response.cookie(COOKIE, token, {
      httpOnly: true, // unreadable from JavaScript
      secure: secureCookie, // HTTPS only in production
      sameSite: 'strict', // never sent by requests coming from another site
      path: '/api',
      maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    });
    response.status(204).end();
  };

  router.post('/login', async (request, response) => {
    const { username, password } = loginSchema.parse(request.body);
    startSession(response, await auth.login(username, password, request.ip ?? 'unknown'));
  });

  router.post('/signup', async (request, response) => {
    const input = signupSchema.parse(request.body);
    startSession(response, await auth.signup(input, request.ip ?? 'unknown'));
  });

  /** Places used and available: shown on the sign-up page. */
  router.get('/seats', (_request, response) => {
    response.json(auth.seats());
  });

  router.post('/logout', (request, response) => {
    auth.logout(sessionToken(request));
    response.clearCookie(COOKIE, { path: '/api' }).status(204).end();
  });

  router.get('/me', requireUser(auth), (_request, response) => {
    response.json(currentUser(response));
  });

  return router;
}

/** The signed-in user's own account: password, deletion, and invitations for the owner. */
export function accountRoutes(auth: AuthService) {
  const router = Router();

  router.put('/account/password', async (request, response) => {
    const { current, next } = changePasswordSchema.parse(request.body);
    await auth.changePassword(currentUser(response).id, current, next, sessionToken(request)!);
    response.status(204).end();
  });

  router.delete('/account', async (request, response) => {
    const { password } = deleteAccountSchema.parse(request.body);
    await auth.deleteAccount(currentUser(response).id, password);
    response.clearCookie(COOKIE, { path: '/api' }).status(204).end();
  });

  router.put('/account/gym', (request, response) => {
    const { gym } = gymSchema.parse(request.body);
    auth.setGym(currentUser(response).id, gym);
    response.json({ ...currentUser(response), gym });
  });

  router.post('/account/invitations', (_request, response) => {
    if (!currentUser(response).isOwner) throw new AuthError('FORBIDDEN', 403);
    response.status(201).json({ code: auth.createInvitation(), seats: auth.seats() });
  });

  return router;
}

/** Lets the request through only with a valid session cookie. */
export function requireUser(auth: AuthService) {
  return (request: Request, response: Response, next: NextFunction) => {
    const user = auth.userFor(sessionToken(request));
    if (!user) {
      response.status(401).json({ error: 'UNAUTHENTICATED' });
      return;
    }
    response.locals.user = user;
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
