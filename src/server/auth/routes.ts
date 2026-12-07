import { Router, type NextFunction, type Request, type Response } from 'express';
import { parseCookie } from 'cookie';
import {
  changePasswordSchema, deleteAccountSchema, googleAccountStartSchema, googleStartSchema, gymSchema, loginSchema, signupSchema,
  type CurrentUser,
} from '../../shared/schemas.js';
import { AuthError, SESSION_DAYS, type AuthService } from './service.js';
import { GOOGLE_FLOW_MS, type GoogleClient, type GoogleFlow, type GoogleIntent } from './google.js';

/**
 * Cookie names. In production (HTTPS) they carry the `__Host-` prefix: the browser then only
 * accepts them from this exact host, Secure, with Path=/ and no Domain. Another site under the
 * same domain (the preproduction, the portfolio) cannot plant or shadow them.
 */
const cookieNames = (secure: boolean) => secure
  ? { session: '__Host-spotter_session', google: '__Host-spotter_google' }
  : { session: 'spotter_session', google: 'spotter_google' };

const sessionToken = (request: Request, secure: boolean) => parseCookie(request.headers.cookie ?? '')[cookieNames(secure).session];

/** The signed-in user, set by requireUser. */
export const currentUser = (response: Response) => response.locals.user as CurrentUser;

function setSessionCookie(response: Response, token: string, secure: boolean) {
  response.cookie(cookieNames(secure).session, token, {
    httpOnly: true, // unreadable from JavaScript
    secure, // HTTPS only in production
    sameSite: 'strict', // never sent by requests coming from another site
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

/** Starts a flow with Google: the state goes in a cookie, the app sends the browser to `url`. */
function startGoogle(request: Request, response: Response, google: GoogleClient, flow: GoogleFlow, secure: boolean) {
  const { state, url } = google.start(flow, request.ip ?? 'unknown');
  response.cookie(cookieNames(secure).google, state, {
    httpOnly: true,
    secure,
    // Lax, not Strict: the cookie must come back with the redirection from Google's site.
    sameSite: 'lax',
    path: '/',
    maxAge: GOOGLE_FLOW_MS,
  });
  response.json({ url });
}

/** Where the app shows the outcome of each flow. */
const RETURN_PATH: Record<GoogleIntent, string> = { login: '/', signup: '/inscription', link: '/compte', confirm: '/compte' };

export function authRoutes(auth: AuthService, secureCookie: boolean, google: GoogleClient | null = null) {
  const router = Router();

  const startSession = (response: Response, token: string) => {
    setSessionCookie(response, token, secureCookie);
    response.status(204).end();
  };

  /** What the sign-in screens may offer. */
  router.get('/options', (_request, response) => {
    response.json({ google: google !== null });
  });

  router.post('/google/start', (request, response) => {
    if (!google) throw new AuthError('FORBIDDEN', 404);
    const input = googleStartSchema.parse(request.body);
    if (input.intent === 'login') {
      startGoogle(request, response, google, { intent: 'login' }, secureCookie);
      return;
    }
    auth.checkGoogleSignup(input, request.ip ?? 'unknown');
    startGoogle(request, response, google, { intent: 'signup', signup: { code: input.code, username: input.username } }, secureCookie);
  });

  // Google sends the browser back here. Every outcome is a redirection to a screen of the app,
  // with `?google=<result>` for it to show.
  router.get('/google/callback', async (request, response) => {
    const client = request.ip ?? 'unknown';
    const names = cookieNames(secureCookie);
    const cookieState = parseCookie(request.headers.cookie ?? '')[names.google];
    response.clearCookie(names.google, { path: '/', secure: secureCookie, httpOnly: true, sameSite: 'lax' });
    const back = (path: string, result: string) => response.redirect(303, `${path}?google=${encodeURIComponent(result)}`);

    const state = typeof request.query.state === 'string' ? request.query.state : '';
    // A state is used once, whatever happens. Only the browser that started the flow can finish
    // it: same state in the URL and in the cookie.
    const taken = google && state ? google.take(state) : null;
    const flow = cookieState === state ? taken : null;
    if (!google || !flow) { back('/', 'GOOGLE_EXPIRED'); return; }
    const path = RETURN_PATH[flow.intent];
    const code = typeof request.query.code === 'string' ? request.query.code : '';
    if (!code) { back(path, 'GOOGLE_CANCELLED'); return; }

    try {
      auth.countAttempt(client);
      const identity = await google.identify(flow, code);
      switch (flow.intent) {
        case 'login':
          setSessionCookie(response, auth.loginWithGoogle(identity), secureCookie);
          break;
        case 'signup':
          setSessionCookie(response, auth.signupWithGoogle(flow.signup!, identity), secureCookie);
          break;
        case 'link':
          auth.linkGoogle(flow.userId!, identity);
          break;
        case 'confirm':
          auth.confirmWithGoogle(flow.userId!, identity);
          break;
      }
      auth.attemptSucceeded(client);
      if (flow.intent === 'login' || flow.intent === 'signup') response.redirect(303, '/');
      else back(path, flow.intent === 'link' ? 'linked' : 'confirmed');
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;
      back(path, error.code);
    }
  });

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
    auth.logout(sessionToken(request, secureCookie));
    response.clearCookie(cookieNames(secureCookie).session, { path: '/', secure: secureCookie, httpOnly: true, sameSite: 'strict' }).status(204).end();
  });

  router.get('/me', requireUser(auth, secureCookie), (_request, response) => {
    response.json(currentUser(response));
  });

  return router;
}

/** The signed-in user's own account: password, Google, deletion, and invitations for the owner. */
export function accountRoutes(auth: AuthService, secureCookie: boolean, google: GoogleClient | null = null) {
  const router = Router();

  router.post('/account/google/start', async (request, response) => {
    if (!google) throw new AuthError('FORBIDDEN', 404);
    const input = googleAccountStartSchema.parse(request.body);
    const userId = currentUser(response).id;
    // Linking gives a lasting way in: an open session alone is not enough, the password is asked.
    if (input.intent === 'link') await auth.checkCanLink(userId, input.password);
    startGoogle(request, response, google, { intent: input.intent, userId }, secureCookie);
  });

  router.delete('/account/google', (request, response) => {
    auth.unlinkGoogle(currentUser(response).id, sessionToken(request, secureCookie)!);
    response.json({ ...currentUser(response), google: null });
  });

  router.put('/account/password', async (request, response) => {
    const { current, next } = changePasswordSchema.parse(request.body);
    await auth.changePassword(currentUser(response).id, current, next, sessionToken(request, secureCookie)!);
    response.status(204).end();
  });

  router.delete('/account', async (request, response) => {
    const { password } = deleteAccountSchema.parse(request.body);
    await auth.deleteAccount(currentUser(response).id, password);
    response.clearCookie(cookieNames(secureCookie).session, { path: '/', secure: secureCookie, httpOnly: true, sameSite: 'strict' }).status(204).end();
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
export function requireUser(auth: AuthService, secure: boolean) {
  return (request: Request, response: Response, next: NextFunction) => {
    const user = auth.userFor(sessionToken(request, secure));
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
