import { createHash, randomBytes } from 'node:crypto';
import { AuthError } from './service.js';

// Sign-in with Google (OpenID Connect, authorization code flow run by the server).
//
// - The browser is sent to Google with a random `state`, a PKCE challenge and a `nonce`. The
//   same `state` sits in an HttpOnly cookie: the answer is only accepted in the browser that
//   asked, once, within 10 minutes.
// - The code is exchanged for an ID token directly with Google, over HTTPS, with the client
//   secret. Since the token comes straight from Google, its claims are checked (audience,
//   issuer, expiry, nonce) without verifying its signature (OpenID Connect Core, 3.1.3.7).
// - Only the scopes `openid email`: Spotter learns the stable Google id (`sub`) and the address.

export const GOOGLE_FLOW_MS = 10 * 60 * 1000;
const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
/** Flows waiting for Google's answer, at most: a flood of starts cannot fill the memory. */
const MAX_FLOWS = 500;
/** Per address: one address cannot take every place and block Google sign-in for everyone. */
const MAX_FLOWS_PER_CLIENT = 5;

/** What the user is doing: signing in, creating an account, linking it, or confirming before deleting it. */
export type GoogleIntent = 'login' | 'signup' | 'link' | 'confirm';

export interface GoogleFlow {
  intent: GoogleIntent;
  /** The signed-in user, for `link` and `confirm`. */
  userId?: number;
  /** The invitation and username chosen before going to Google, for `signup`. */
  signup?: { code: string; username: string };
}

interface PendingFlow extends GoogleFlow {
  client: string;
  verifier: string;
  nonce: string;
  expires: number;
}

export interface GoogleIdentity {
  sub: string;
  /** Only a verified address is kept, for display. */
  email: string | null;
}

const random = () => randomBytes(32).toString('base64url');
const base64url = (value: Buffer) => value.toString('base64url');

/** Checks the claims of an ID token received directly from Google's token endpoint. */
export function verifyIdToken(idToken: string, expected: { clientId: string; nonce: string; now: number }): GoogleIdentity {
  const parts = idToken.split('.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8'));
  } catch {
    throw new AuthError('GOOGLE_FAILED', 502);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AuthError('GOOGLE_FAILED', 502);
  const claims = parsed as Record<string, unknown>;
  const audienceOk = Array.isArray(claims.aud)
    ? claims.aud.includes(expected.clientId) && claims.azp === expected.clientId
    : claims.aud === expected.clientId;
  const valid = parts.length === 3
    && audienceOk
    && typeof claims.iss === 'string' && ISSUERS.includes(claims.iss)
    && typeof claims.exp === 'number' && claims.exp * 1000 > expected.now
    && claims.nonce === expected.nonce
    && typeof claims.sub === 'string' && claims.sub.length > 0 && claims.sub.length <= 255;
  if (!valid) throw new AuthError('GOOGLE_FAILED', 502);
  const email = claims.email_verified === true && typeof claims.email === 'string' && claims.email.length <= 320 ? claims.email : null;
  return { sub: claims.sub as string, email };
}

export function createGoogleClient(
  config: { clientId: string; clientSecret: string; redirectUri: string },
  fetchImpl: typeof fetch = fetch,
  now = () => Date.now(),
) {
  const flows = new Map<string, PendingFlow>(); // state → flow

  function purge() {
    for (const [state, flow] of flows) if (flow.expires <= now()) flows.delete(state);
  }

  return {
    /** A new flow: the `state` for the cookie and the Google address to send the browser to. */
    start(flow: GoogleFlow, client: string): { state: string; url: string } {
      purge();
      const mine = [...flows.values()].filter(pending => pending.client === client).length;
      if (flows.size >= MAX_FLOWS || mine >= MAX_FLOWS_PER_CLIENT) throw new AuthError('RATE_LIMITED', 429);
      const state = random();
      const verifier = random();
      const nonce = random();
      flows.set(state, { ...flow, client, verifier, nonce, expires: now() + GOOGLE_FLOW_MS });
      const url = new URL(AUTHORIZE_URL);
      url.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: config.redirectUri,
        response_type: 'code',
        scope: 'openid email',
        state,
        nonce,
        code_challenge: base64url(createHash('sha256').update(verifier).digest()),
        code_challenge_method: 'S256',
        prompt: 'select_account',
      }).toString();
      return { state, url: url.toString() };
    },

    /** The flow of a `state`, used once: null if unknown, already used or expired. */
    take(state: string): (GoogleFlow & { verifier: string; nonce: string }) | null {
      const flow = flows.get(state);
      flows.delete(state);
      return flow && flow.expires > now() ? flow : null;
    },

    /** Exchanges Google's code for the identity of the person who signed in. */
    async identify(flow: { verifier: string; nonce: string }, code: string): Promise<GoogleIdentity> {
      let body: unknown;
      try {
        const response = await fetchImpl(TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            code,
            code_verifier: flow.verifier,
            redirect_uri: config.redirectUri,
            grant_type: 'authorization_code',
          }).toString(),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`Google a répondu ${response.status}`);
        body = await response.json();
      } catch {
        // The reason is not logged: Google's answer can echo the code.
        throw new AuthError('GOOGLE_FAILED', 502);
      }
      const idToken = body && typeof body === 'object' && 'id_token' in body ? body.id_token : undefined;
      if (typeof idToken !== 'string') throw new AuthError('GOOGLE_FAILED', 502);
      return verifyIdToken(idToken, { clientId: config.clientId, nonce: flow.nonce, now: now() });
    },
  };
}

export type GoogleClient = ReturnType<typeof createGoogleClient>;
