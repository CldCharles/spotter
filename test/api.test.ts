import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import { createAuthService } from '../src/server/auth/service';
import type { Config } from '../src/server/config';
import { openDatabase } from '../src/server/database';
import { createTrainingRepository } from '../src/server/training/repository';
import { createBodyRepository } from '../src/server/body/repository';
import { createExerciseRepository } from '../src/server/exercises/repository';
import { createTicketRepository } from '../src/server/tickets/repository';

const ORIGIN = 'https://gym.example.com';
const config: Config = { production: false, host: '127.0.0.1', port: 0, socketPath: null, databasePath: ':memory:', publicOrigin: ORIGIN, maxUsers: 3, google: null };
const PROGRAM_ID = '2b9a6c1e-8f0d-4a4e-9a51-0c8f6f0e7a10';
const WORKOUT_ID = '9d2f0b1a-3c4e-4f5a-8b6c-7d8e9f0a1b2c';

const plan = { exerciseId: 'hs-iso-row', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 };
const workout = {
  programId: PROGRAM_ID,
  programName: 'Pull',
  startedAt: '2026-11-27T09:00:00.000Z',
  finishedAt: '2026-11-27T10:00:00.000Z',
  exercises: [{ plan, sets: [{ weight: 50, reps: 12 }, { weight: 50, reps: 10 }] }],
};

async function setup() {
  const db = openDatabase(':memory:');
  const auth = createAuthService(db, { maxUsers: config.maxUsers });
  await auth.setOwner('charles', 'un-mot-de-passe-solide');
  const app = createApp({ config, auth, training: createTrainingRepository(db), body: createBodyRepository(db), exercises: createExerciseRepository(db), tickets: createTicketRepository(db) });
  const agent = request.agent(app);
  await agent.post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: 'un-mot-de-passe-solide' }).expect(204);
  return { app, agent, auth };
}

describe('API', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });

  it('sets a strict HttpOnly session cookie', async () => {
    const response = await request(ctx.app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: 'un-mot-de-passe-solide' });
    const cookie = response.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/^spotter_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });

  it('names the session cookie __Host- in production, so another site of the domain cannot plant it', async () => {
    const db = openDatabase(':memory:');
    const auth = createAuthService(db, { maxUsers: 3 });
    await auth.setOwner('charles', 'un-mot-de-passe-solide');
    const app = createApp({ config: { ...config, production: true }, auth, training: createTrainingRepository(db), body: createBodyRepository(db), exercises: createExerciseRepository(db), tickets: createTicketRepository(db) });
    const response = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: 'un-mot-de-passe-solide' }).expect(204);
    const cookie = response.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/^__Host-spotter_session=[^;]+; Max-Age=\d+; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Strict$/);
    const token = cookie.split(';')[0]!;
    await request(app).get('/api/auth/me').set('Cookie', token).expect(200);
    await request(app).get('/api/auth/me').set('Cookie', token.replace('__Host-', '')).expect(401);
  });

  it('refuses a wrong password, then blocks after too many failures', async () => {
    const attempt = () => request(ctx.app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: 'faux' });
    expect((await attempt()).status).toBe(401);
    for (let i = 0; i < 9; i++) await attempt();
    expect((await attempt()).status).toBe(429);
  });

  it('cannot be raced past the limit with parallel attempts', async () => {
    const attempts = Array.from({ length: 15 }, () =>
      request(ctx.app).post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: 'faux' }));
    const statuses = (await Promise.all(attempts)).map(response => response.status);
    expect(statuses.filter(status => status === 401)).toHaveLength(10);
    expect(statuses.filter(status => status === 429)).toHaveLength(5);
  });

  it('allows machine photos from Gymbox only', async () => {
    const { headers } = await request(ctx.app).get('/api/health');
    expect(headers['content-security-policy']).toMatch(/img-src 'self' data: https:\/\/gymboxx-images-prod\.supp\.fitness https:\/\/d3cx1yvwneq689\.cloudfront\.net;/);
  });

  it('requires a session for training data', async () => {
    await request(ctx.app).get('/api/programs').expect(401);
  });

  it('refuses writes coming from another site', async () => {
    await ctx.agent.put(`/api/programs/${PROGRAM_ID}`).set('Origin', 'https://evil.example').send({ name: 'Pull', exercises: [plan] }).expect(403);
  });

  it('saves and lists programs, and rejects unknown exercises or fields', async () => {
    await ctx.agent.put(`/api/programs/${PROGRAM_ID}`).set('Origin', ORIGIN).send({ name: 'Pull', exercises: [plan] }).expect(200);
    const { body } = await ctx.agent.get('/api/programs').expect(200);
    expect(body).toMatchObject([{ id: PROGRAM_ID, name: 'Pull', exercises: [plan] }]);

    await ctx.agent.put(`/api/programs/${PROGRAM_ID}`).set('Origin', ORIGIN).send({ name: 'Pull', exercises: [{ ...plan, exerciseId: 'inconnu' }] }).expect(400);
    await ctx.agent.put(`/api/programs/${PROGRAM_ID}`).set('Origin', ORIGIN).send({ name: 'Pull', exercises: [plan], admin: true }).expect(400);
  });

  it('saves a workout once even if the app sends it twice', async () => {
    await ctx.agent.put(`/api/workouts/${WORKOUT_ID}`).set('Origin', ORIGIN).send(workout).expect(200);
    await ctx.agent.put(`/api/workouts/${WORKOUT_ID}`).set('Origin', ORIGIN).send(workout).expect(200);
    const { body } = await ctx.agent.get('/api/workouts').expect(200);
    expect(body).toHaveLength(1);
  });

  it('returns the last sets done for each exercise', async () => {
    await ctx.agent.put(`/api/workouts/${WORKOUT_ID}`).set('Origin', ORIGIN).send(workout).expect(200);
    const { body } = await ctx.agent.get('/api/workouts/last-performances').expect(200);
    expect(body['hs-iso-row']).toEqual({ date: workout.finishedAt, sets: workout.exercises[0]!.sets });
  });

  it('saves the body profile and measurements, most recent first', async () => {
    await ctx.agent.put('/api/body/profile').set('Origin', ORIGIN).send({ heightCm: 178, birthDate: '1996-03-14' }).expect(200);
    const first = '1c4a1e2b-3d4f-4a5b-8c6d-7e8f9a0b1c2d';
    const second = '2c4a1e2b-3d4f-4a5b-8c6d-7e8f9a0b1c2d';
    await ctx.agent.put(`/api/body/measurements/${first}`).set('Origin', ORIGIN).send({ date: '2026-11-01', weightKg: 75.4, bodyFatPercent: null, waistCm: null }).expect(200);
    await ctx.agent.put(`/api/body/measurements/${second}`).set('Origin', ORIGIN).send({ date: '2026-11-28', weightKg: 76.1, bodyFatPercent: 14.5, waistCm: 80 }).expect(200);
    const { body } = await ctx.agent.get('/api/body').expect(200);
    expect(body.profile).toEqual({ heightCm: 178, birthDate: '1996-03-14' });
    expect(body.measurements.map((m: { id: string }) => m.id)).toEqual([second, first]);

    await ctx.agent.put(`/api/body/measurements/${first}`).set('Origin', ORIGIN).send({ date: 'hier', weightKg: 75, bodyFatPercent: null, waistCm: null }).expect(400);
    await ctx.agent.delete(`/api/body/measurements/${first}`).set('Origin', ORIGIN).expect(204);
  });

  it('signs out and forgets the session', async () => {
    await ctx.agent.post('/api/auth/logout').set('Origin', ORIGIN).expect(204);
    await ctx.agent.get('/api/auth/me').expect(401);
  });
});
