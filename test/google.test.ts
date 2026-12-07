import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import { createAuthService } from '../src/server/auth/service';
import { createGoogleClient, verifyIdToken } from '../src/server/auth/google';
import type { Config } from '../src/server/config';
import { openDatabase } from '../src/server/database';
import { createTrainingRepository } from '../src/server/training/repository';
import { createBodyRepository } from '../src/server/body/repository';
import { createExerciseRepository } from '../src/server/exercises/repository';
import { createTicketRepository } from '../src/server/tickets/repository';

// Sign-in with Google: only linked accounts sign in, new accounts still need an invitation,
// and a flow can only be finished once, by the browser that started it, within 10 minutes.

const ORIGIN = 'https://gym.example.com';
const CLIENT_ID = 'spotter-test.apps.googleusercontent.com';
const config: Config = {
  production: false, host: '127.0.0.1', port: 0, socketPath: null, databasePath: ':memory:', publicOrigin: ORIGIN, maxUsers: 4,
  google: { clientId: CLIENT_ID, clientSecret: 'secret-de-test' },
};
const OWNER_PASSWORD = 'mot-de-passe-du-proprio';
const LEA = { sub: '1001', email: 'lea@example.com' };
const TOM = { sub: '1002', email: 'tom@example.com' };

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const idToken = (claims: object) => `${encode({ alg: 'RS256' })}.${encode(claims)}.signature`;

async function setup() {
  let clock = Date.parse('2026-12-06T10:00:00Z');
  const now = () => clock;
  /** Codes Google would hand out: code → who signed in, with the nonce of the flow. */
  const codes = new Map<string, object>();
  const fakeFetch = (async (_url: string, init: RequestInit) => {
    const claims = codes.get(new URLSearchParams(String(init.body)).get('code') ?? '');
    if (!claims) return new Response('{"error":"invalid_grant"}', { status: 400 });
    return Response.json({ id_token: idToken(claims) });
  }) as typeof fetch;

  const db = openDatabase(':memory:');
  const auth = createAuthService(db, { maxUsers: config.maxUsers }, now);
  await auth.setOwner('charles', OWNER_PASSWORD);
  const google = createGoogleClient({ ...config.google!, redirectUri: `${ORIGIN}/api/auth/google/callback` }, fakeFetch, now);
  const app = createApp({
    config, auth, google,
    training: createTrainingRepository(db), body: createBodyRepository(db), exercises: createExerciseRepository(db), tickets: createTicketRepository(db),
  });

  const owner = request.agent(app);
  await owner.post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: OWNER_PASSWORD }).expect(204);
  const invite = async () => (await owner.post('/api/account/invitations').set('Origin', ORIGIN).expect(201)).body.code as string;

  /** Starts a flow and returns the state and nonce Google would receive. */
  async function start(agent: ReturnType<typeof request.agent>, path: string, body: object) {
    const response = await agent.post(path).set('Origin', ORIGIN).send(body);
    if (response.status !== 200) return { response, state: '', nonce: '' };
    const url = new URL(response.body.url as string);
    return { response, state: url.searchParams.get('state')!, nonce: url.searchParams.get('nonce')! };
  }

  /** Google sends the browser back after `who` signed in; returns where the app is sent. */
  async function callback(agent: ReturnType<typeof request.agent>, state: string, nonce: string, who: { sub: string; email: string }) {
    const code = `code-${codes.size}`;
    codes.set(code, { iss: 'https://accounts.google.com', aud: CLIENT_ID, exp: Math.floor(clock / 1000) + 3600, nonce, sub: who.sub, email: who.email, email_verified: true });
    const response = await agent.get(`/api/auth/google/callback?state=${state}&code=${code}`).expect(303);
    return response.headers.location as string;
  }

  /** A whole trip to Google. */
  async function viaGoogle(agent: ReturnType<typeof request.agent>, path: string, body: object, who: { sub: string; email: string }) {
    const { response, state, nonce } = await start(agent, path, body);
    expect(response.status).toBe(200);
    return callback(agent, state, nonce, who);
  }

  return { app, db, owner, invite, start, callback, viaGoogle, advance: (ms: number) => { clock += ms; } };
}

describe('verifyIdToken', () => {
  const expected = { clientId: CLIENT_ID, nonce: 'n', now: Date.parse('2026-12-06T10:00:00Z') };
  const good = { iss: 'https://accounts.google.com', aud: CLIENT_ID, exp: expected.now / 1000 + 60, nonce: 'n', sub: '42', email: 'a@b.c', email_verified: true };

  it('accepts a token meant for Spotter and keeps only a verified address', () => {
    expect(verifyIdToken(idToken(good), expected)).toEqual({ sub: '42', email: 'a@b.c' });
    expect(verifyIdToken(idToken({ ...good, email_verified: false }), expected)).toEqual({ sub: '42', email: null });
  });

  it.each([
    ['another audience', { aud: 'other-app' }],
    ['another issuer', { iss: 'https://evil.example.com' }],
    ['an expired token', { exp: expected.now / 1000 - 1 }],
    ['another nonce', { nonce: 'other' }],
    ['no subject', { sub: '' }],
  ])('refuses %s', (_label, change) => {
    expect(() => verifyIdToken(idToken({ ...good, ...change }), expected)).toThrow('GOOGLE_FAILED');
  });

  it('refuses something that is not a token', () => {
    expect(() => verifyIdToken('not-a-token', expected)).toThrow('GOOGLE_FAILED');
    expect(() => verifyIdToken(`a.${Buffer.from('null').toString('base64url')}.c`, expected)).toThrow('GOOGLE_FAILED');
  });
});

describe('sign-in with Google', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });

  it('says when it is available', async () => {
    expect((await request(ctx.app).get('/api/auth/options').expect(200)).body).toEqual({ google: true });
  });

  it('does not sign in a Google account linked to no account', async () => {
    const agent = request.agent(ctx.app);
    expect(await ctx.viaGoogle(agent, '/api/auth/google/start', { intent: 'login' }, LEA)).toBe('/?google=GOOGLE_UNKNOWN');
    await agent.get('/api/auth/me').expect(401);
  });

  it('creates an account with an invitation and Google, without password, then signs it in', async () => {
    const code = await ctx.invite();
    const agent = request.agent(ctx.app);
    expect(await ctx.viaGoogle(agent, '/api/auth/google/start', { intent: 'signup', code, username: 'lea', consent: true }, LEA)).toBe('/');
    expect((await agent.get('/api/auth/me').expect(200)).body).toMatchObject({ username: 'lea', google: { email: LEA.email }, hasPassword: false });

    // The invitation is used up, and no password works for this account.
    const other = await ctx.start(request.agent(ctx.app), '/api/auth/google/start', { intent: 'signup', code, username: 'tom', consent: true });
    expect(other.response.body.error).toBe('INVALID_INVITATION');
    await request(ctx.app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'lea', password: 'nimporte-quoi-du-tout' }).expect(401);

    const later = request.agent(ctx.app);
    expect(await ctx.viaGoogle(later, '/api/auth/google/start', { intent: 'login' }, LEA)).toBe('/');
    expect((await later.get('/api/auth/me').expect(200)).body.username).toBe('lea');
  });

  it('refuses a wrong invitation before going to Google, and counts it as a failed attempt', async () => {
    const agent = request.agent(ctx.app);
    for (let attempt = 0; attempt < 10; attempt++) {
      const { response } = await ctx.start(agent, '/api/auth/google/start', { intent: 'signup', code: 'FAUX-CODE', username: 'lea', consent: true });
      expect(response.body.error).toBe('INVALID_INVITATION');
    }
    const { response } = await ctx.start(agent, '/api/auth/google/start', { intent: 'signup', code: 'FAUX-CODE', username: 'lea', consent: true });
    expect(response.status).toBe(429);
  });

  it('does not create a second account for a Google account already linked', async () => {
    await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, LEA);
    const agent = request.agent(ctx.app);
    const code = await ctx.invite();
    expect(await ctx.viaGoogle(agent, '/api/auth/google/start', { intent: 'signup', code, username: 'lea', consent: true }, LEA))
      .toBe('/inscription?google=GOOGLE_TAKEN');
    await agent.get('/api/auth/me').expect(401);
  });

  it('links an existing account, which can then sign in with Google or its password', async () => {
    expect(await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, TOM)).toBe('/compte?google=linked');
    expect((await ctx.owner.get('/api/auth/me').expect(200)).body).toMatchObject({ google: { email: TOM.email }, hasPassword: true });

    const phone = request.agent(ctx.app);
    expect(await ctx.viaGoogle(phone, '/api/auth/google/start', { intent: 'login' }, TOM)).toBe('/');
    expect((await phone.get('/api/auth/me').expect(200)).body.username).toBe('charles');
  });

  it('asks the password to link, and refuses to replace a Google account already linked', async () => {
    const wrong = await ctx.start(ctx.owner, '/api/account/google/start', { intent: 'link', password: 'pas-le-bon-mot' });
    expect(wrong.response.status).toBe(401);
    await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, TOM);
    const again = await ctx.start(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD });
    expect(again.response.body.error).toBe('GOOGLE_ALREADY_LINKED');

    // An account created with Google has no password: its link can never be replaced.
    const code = await ctx.invite();
    const lea = request.agent(ctx.app);
    await ctx.viaGoogle(lea, '/api/auth/google/start', { intent: 'signup', code, username: 'lea', consent: true }, LEA);
    expect((await ctx.start(lea, '/api/account/google/start', { intent: 'link', password: 'nimporte-quoi' })).response.status).toBe(409);
  });

  it('signs out the other devices when Google is unlinked', async () => {
    await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, TOM);
    const phone = request.agent(ctx.app);
    await ctx.viaGoogle(phone, '/api/auth/google/start', { intent: 'login' }, TOM);
    await ctx.owner.delete('/api/account/google').set('Origin', ORIGIN).expect(200);
    await phone.get('/api/auth/me').expect(401);
    await ctx.owner.get('/api/auth/me').expect(200);
  });

  it('keeps at most 5 flows waiting per address', async () => {
    const agent = request.agent(ctx.app);
    for (let flow = 0; flow < 5; flow++) expect((await ctx.start(agent, '/api/auth/google/start', { intent: 'login' })).response.status).toBe(200);
    expect((await ctx.start(agent, '/api/auth/google/start', { intent: 'login' })).response.status).toBe(429);
    ctx.advance(10 * 60 * 1000 + 1);
    expect((await ctx.start(agent, '/api/auth/google/start', { intent: 'login' })).response.status).toBe(200);
  });

  it('refuses to link a Google account that belongs to another account', async () => {
    const code = await ctx.invite();
    await ctx.viaGoogle(request.agent(ctx.app), '/api/auth/google/start', { intent: 'signup', code, username: 'lea', consent: true }, LEA);
    expect(await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, LEA)).toBe('/compte?google=GOOGLE_TAKEN');
    expect((await ctx.owner.get('/api/auth/me').expect(200)).body.google).toBeNull();
  });

  it('unlinks only an account that keeps a password', async () => {
    await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, TOM);
    expect((await ctx.owner.delete('/api/account/google').set('Origin', ORIGIN).expect(200)).body.google).toBeNull();
    expect(await ctx.viaGoogle(request.agent(ctx.app), '/api/auth/google/start', { intent: 'login' }, TOM)).toBe('/?google=GOOGLE_UNKNOWN');

    const code = await ctx.invite();
    const lea = request.agent(ctx.app);
    await ctx.viaGoogle(lea, '/api/auth/google/start', { intent: 'signup', code, username: 'lea', consent: true }, LEA);
    expect((await lea.delete('/api/account/google').set('Origin', ORIGIN).expect(409)).body.error).toBe('NO_PASSWORD');
  });

  it('only finishes a flow in the browser that started it, once', async () => {
    await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, TOM);
    const victim = request.agent(ctx.app);
    const attacker = request.agent(ctx.app);
    const { state, nonce } = await ctx.start(attacker, '/api/auth/google/start', { intent: 'login' });

    // The victim follows the attacker's link to Google: their browser has no matching cookie.
    expect(await ctx.callback(victim, state, nonce, TOM)).toBe('/?google=GOOGLE_EXPIRED');
    await victim.get('/api/auth/me').expect(401);
    // And the flow is gone for the attacker too.
    expect(await ctx.callback(attacker, state, nonce, TOM)).toBe('/?google=GOOGLE_EXPIRED');
    await attacker.get('/api/auth/me').expect(401);
  });

  it('refuses a state that does not match, and a flow older than 10 minutes', async () => {
    await ctx.viaGoogle(ctx.owner, '/api/account/google/start', { intent: 'link', password: OWNER_PASSWORD }, TOM);
    const agent = request.agent(ctx.app);
    const first = await ctx.start(agent, '/api/auth/google/start', { intent: 'login' });
    expect(await ctx.callback(agent, `${first.state}x`, first.nonce, TOM)).toBe('/?google=GOOGLE_EXPIRED');

    const second = await ctx.start(agent, '/api/auth/google/start', { intent: 'login' });
    ctx.advance(10 * 60 * 1000 + 1);
    expect(await ctx.callback(agent, second.state, second.nonce, TOM)).toBe('/?google=GOOGLE_EXPIRED');
    await agent.get('/api/auth/me').expect(401);
  });

  it('sends back a cancelled sign-in and a token Google would not give', async () => {
    const agent = request.agent(ctx.app);
    const cancelled = await ctx.start(agent, '/api/auth/google/start', { intent: 'login' });
    const response = await agent.get(`/api/auth/google/callback?state=${cancelled.state}&error=access_denied`).expect(303);
    expect(response.headers.location).toBe('/?google=GOOGLE_CANCELLED');

    const unknownCode = await ctx.start(agent, '/api/auth/google/start', { intent: 'login' });
    const failed = await agent.get(`/api/auth/google/callback?state=${unknownCode.state}&code=made-up`).expect(303);
    expect(failed.headers.location).toBe('/?google=GOOGLE_FAILED');
  });

  it('deletes an account without password only after a confirmation with its own Google account', async () => {
    const code = await ctx.invite();
    const lea = request.agent(ctx.app);
    await ctx.viaGoogle(lea, '/api/auth/google/start', { intent: 'signup', code, username: 'lea', consent: true }, LEA);

    await lea.delete('/api/account').set('Origin', ORIGIN).send({}).expect(401);
    expect(await ctx.viaGoogle(lea, '/api/account/google/start', { intent: 'confirm' }, TOM)).toBe('/compte?google=GOOGLE_MISMATCH');
    await lea.delete('/api/account').set('Origin', ORIGIN).send({}).expect(401);

    expect(await ctx.viaGoogle(lea, '/api/account/google/start', { intent: 'confirm' }, LEA)).toBe('/compte?google=confirmed');
    ctx.advance(10 * 60 * 1000 + 1);
    await lea.delete('/api/account').set('Origin', ORIGIN).send({}).expect(401);

    await ctx.viaGoogle(lea, '/api/account/google/start', { intent: 'confirm' }, LEA);
    await lea.delete('/api/account').set('Origin', ORIGIN).send({}).expect(204);
    expect(ctx.db.prepare("SELECT 1 FROM users WHERE username = 'lea'").get()).toBeUndefined();
  });

  it('still asks the password to delete an account that has one', async () => {
    const code = await ctx.invite();
    const tom = request.agent(ctx.app);
    await tom.post('/api/auth/signup').set('Origin', ORIGIN).send({ code, username: 'tom', password: 'mot-de-passe-de-tom', consent: true }).expect(204);
    await ctx.viaGoogle(tom, '/api/account/google/start', { intent: 'link', password: 'mot-de-passe-de-tom' }, TOM);
    await ctx.viaGoogle(tom, '/api/account/google/start', { intent: 'confirm' }, TOM);
    await tom.delete('/api/account').set('Origin', ORIGIN).send({}).expect(401);
    await tom.delete('/api/account').set('Origin', ORIGIN).send({ password: 'mot-de-passe-de-tom' }).expect(204);
  });

  it('refuses to start a flow from another site, or for the account routes without a session', async () => {
    await request(ctx.app).post('/api/auth/google/start').set('Origin', 'https://evil.example.com').send({ intent: 'login' }).expect(403);
    await request(ctx.app).post('/api/account/google/start').set('Origin', ORIGIN).send({ intent: 'confirm' }).expect(401);
  });
});

describe('without Google configured', () => {
  it('hides the option and refuses the flows', async () => {
    const db = openDatabase(':memory:');
    const auth = createAuthService(db, { maxUsers: 3 });
    const app = createApp({
      config: { ...config, google: null }, auth,
      training: createTrainingRepository(db), body: createBodyRepository(db), exercises: createExerciseRepository(db), tickets: createTicketRepository(db),
    });
    expect((await request(app).get('/api/auth/options').expect(200)).body).toEqual({ google: false });
    await request(app).post('/api/auth/google/start').set('Origin', ORIGIN).send({ intent: 'login' }).expect(404);
    expect((await request(app).get('/api/auth/google/callback?state=x&code=y').expect(303)).headers.location).toBe('/?google=GOOGLE_EXPIRED');
  });
});
