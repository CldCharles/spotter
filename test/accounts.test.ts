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

// Several users: invitations, places, and above all that nobody reaches anyone else's data.

const ORIGIN = 'https://gym.example.com';
const config: Config = { production: false, host: '127.0.0.1', port: 0, socketPath: null, databasePath: ':memory:', publicOrigin: ORIGIN, maxUsers: 3, google: null };
const OWNER_PASSWORD = 'mot-de-passe-du-proprio';
const FRIEND_PASSWORD = 'mot-de-passe-de-l-ami';

const ID = {
  program: '2b9a6c1e-8f0d-4a4e-9a51-0c8f6f0e7a10',
  workout: '9d2f0b1a-3c4e-4f5a-8b6c-7d8e9f0a1b2c',
  measurement: '1c4a1e2b-3d4f-4a5b-8c6d-7e8f9a0b1c2d',
};
const plan = { exerciseId: 'hs-iso-row', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 };
const program = { name: 'Pull', exercises: [plan] };
const workout = {
  programId: ID.program, programName: 'Pull', startedAt: '2026-11-27T09:00:00.000Z', finishedAt: '2026-11-27T10:00:00.000Z',
  exercises: [{ plan, sets: [{ weight: 50, reps: 12 }] }],
};
const measurement = { date: '2026-11-28', weightKg: 76, bodyFatPercent: null, waistCm: null };

async function setup() {
  const db = openDatabase(':memory:');
  const auth = createAuthService(db, { maxUsers: config.maxUsers });
  await auth.setOwner('charles', OWNER_PASSWORD);
  const app = createApp({ config, auth, training: createTrainingRepository(db), body: createBodyRepository(db), exercises: createExerciseRepository(db), tickets: createTicketRepository(db) });
  const owner = request.agent(app);
  await owner.post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: OWNER_PASSWORD }).expect(204);
  const invite = async () => (await owner.post('/api/account/invitations').set('Origin', ORIGIN).expect(201)).body.code as string;
  const join = async (username: string, code: string) => {
    const agent = request.agent(app);
    const response = await agent.post('/api/auth/signup').set('Origin', ORIGIN).send({ code, username, password: FRIEND_PASSWORD, consent: true });
    return { agent, response };
  };
  return { app, db, owner, invite, join };
}

describe('accounts', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });

  it('lets a friend join once with an invitation code, which then stops working', async () => {
    const code = await ctx.invite();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const { agent, response } = await ctx.join('lea', code.toLowerCase().replace('-', ' '));
    expect(response.status).toBe(204);
    expect((await agent.get('/api/auth/me').expect(200)).body).toMatchObject({ username: 'lea', isOwner: false });
    expect((await ctx.join('tom', code)).response.body.error).toBe('INVALID_INVITATION');
  });

  it('refuses unknown codes, taken usernames, missing consent and a full app', async () => {
    expect((await ctx.join('lea', 'AAAA-AAAA')).response.body.error).toBe('INVALID_INVITATION');
    expect((await ctx.join('Charles', await ctx.invite())).response.body.error).toBe('USERNAME_TAKEN');
    const noConsent = await request(ctx.app).post('/api/auth/signup').set('Origin', ORIGIN)
      .send({ code: await ctx.invite(), username: 'lea', password: FRIEND_PASSWORD, consent: false });
    expect(noConsent.status).toBe(400);
    expect((await ctx.join('lea', await ctx.invite())).response.status).toBe(204);
    expect((await ctx.join('tom', await ctx.invite())).response.status).toBe(204);
    // 3 places: owner, lea, tom.
    expect((await ctx.join('zoe', await ctx.invite())).response.body.error).toBe('NO_SEATS');
    expect((await request(ctx.app).get('/api/auth/seats').expect(200)).body).toEqual({ used: 3, max: 3 });
  });

  it('only lets the owner create invitations', async () => {
    const { agent } = await ctx.join('lea', await ctx.invite());
    await agent.post('/api/account/invitations').set('Origin', ORIGIN).expect(403);
  });

  it('never shows or changes another user’s programs, workouts or measurements', async () => {
    const { owner } = ctx;
    await owner.put(`/api/programs/${ID.program}`).set('Origin', ORIGIN).send(program).expect(200);
    await owner.put(`/api/workouts/${ID.workout}`).set('Origin', ORIGIN).send(workout).expect(200);
    await owner.put(`/api/body/measurements/${ID.measurement}`).set('Origin', ORIGIN).send(measurement).expect(200);
    await owner.put('/api/body/profile').set('Origin', ORIGIN).send({ heightCm: 178, birthDate: '1996-03-14' }).expect(200);

    const { agent: friend } = await ctx.join('lea', await ctx.invite());
    // Nothing of the owner's is listed.
    expect((await friend.get('/api/programs')).body).toEqual([]);
    expect((await friend.get('/api/workouts')).body).toEqual([]);
    expect((await friend.get('/api/workouts/last-performances')).body).toEqual({});
    expect((await friend.get('/api/body')).body).toEqual({ profile: { heightCm: null, birthDate: null }, measurements: [] });

    // Reusing the owner's ids neither overwrites nor deletes their data.
    await friend.put(`/api/programs/${ID.program}`).set('Origin', ORIGIN).send({ ...program, name: 'Piraté' }).expect(404);
    await friend.put(`/api/workouts/${ID.workout}`).set('Origin', ORIGIN).send({ ...workout, programName: 'Piraté' }).expect(404);
    await friend.put(`/api/body/measurements/${ID.measurement}`).set('Origin', ORIGIN).send({ ...measurement, weightKg: 1000 / 10 }).expect(404);
    await friend.delete(`/api/programs/${ID.program}`).set('Origin', ORIGIN).expect(404);
    await friend.delete(`/api/workouts/${ID.workout}`).set('Origin', ORIGIN).expect(404);
    await friend.delete(`/api/body/measurements/${ID.measurement}`).set('Origin', ORIGIN).expect(404);
    await friend.put('/api/body/profile').set('Origin', ORIGIN).send({ heightCm: 160, birthDate: null }).expect(200);

    expect((await owner.get('/api/programs')).body).toMatchObject([{ id: ID.program, name: 'Pull' }]);
    expect((await owner.get('/api/workouts')).body).toMatchObject([{ id: ID.workout, programName: 'Pull' }]);
    expect((await owner.get('/api/body')).body).toMatchObject({ profile: { heightCm: 178 }, measurements: [{ weightKg: 76 }] });
  });

  it('changes the password and signs out the other devices only', async () => {
    const { agent, response } = await ctx.join('lea', await ctx.invite());
    expect(response.status).toBe(204);
    const otherDevice = request.agent(ctx.app);
    await otherDevice.post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'lea', password: FRIEND_PASSWORD }).expect(204);
    await agent.put('/api/account/password').set('Origin', ORIGIN).send({ current: 'faux', next: 'un-nouveau-mot-de-passe' }).expect(401);
    await agent.put('/api/account/password').set('Origin', ORIGIN).send({ current: FRIEND_PASSWORD, next: 'un-nouveau-mot-de-passe' }).expect(204);
    await agent.get('/api/auth/me').expect(200);
    await otherDevice.get('/api/auth/me').expect(401);
  });

  it('limits password guesses from an open session', async () => {
    const { agent } = await ctx.join('lea', await ctx.invite());
    for (let i = 0; i < 10; i++) await agent.put('/api/account/password').set('Origin', ORIGIN).send({ current: 'faux', next: 'un-nouveau-mot-de-passe' });
    await agent.put('/api/account/password').set('Origin', ORIGIN).send({ current: FRIEND_PASSWORD, next: 'un-nouveau-mot-de-passe' }).expect(429);
  });

  it('accepts only unaccented usernames (case-insensitive uniqueness)', async () => {
    expect((await ctx.join('Éloïse', await ctx.invite())).response.status).toBe(400);
  });

  it('deletes an account with all of its data, and frees its place; the owner cannot be deleted', async () => {
    const { agent } = await ctx.join('lea', await ctx.invite());
    await agent.put(`/api/workouts/${ID.workout}`).set('Origin', ORIGIN).send(workout).expect(200);
    await agent.delete('/api/account').set('Origin', ORIGIN).send({ password: 'faux' }).expect(401);
    await agent.delete('/api/account').set('Origin', ORIGIN).send({ password: FRIEND_PASSWORD }).expect(204);
    await agent.get('/api/auth/me').expect(401);
    expect(ctx.db.prepare('SELECT count(*) AS n FROM workouts').get()).toEqual({ n: 0 });
    expect((await request(ctx.app).get('/api/auth/seats')).body.used).toBe(1);
    await ctx.owner.delete('/api/account').set('Origin', ORIGIN).send({ password: OWNER_PASSWORD }).expect(403);
  });
});

describe('gyms and custom exercises', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });
  const CUSTOM = 'custom-3f2b6c1e-8f0d-4a4e-9a51-0c8f6f0e7a10';
  const custom = { name: 'Oiseau assis', muscle: 'shoulders', equipment: 'dumbbell', pattern: 'rear-delt' };

  it('lets each user choose their gym (none by default)', async () => {
    const { agent } = await ctx.join('lea', await ctx.invite());
    expect((await agent.get('/api/auth/me')).body.gym).toBeNull();
    await agent.put('/api/account/gym').set('Origin', ORIGIN).send({ gym: 'gymbox-sinchon-1' }).expect(200);
    await agent.put('/api/account/gym').set('Origin', ORIGIN).send({ gym: 'une-autre-salle' }).expect(400);
    expect((await agent.get('/api/auth/me')).body.gym).toBe('gymbox-sinchon-1');
  });

  it('lets each user use only their own custom exercises', async () => {
    await ctx.owner.put(`/api/exercises/${CUSTOM}`).set('Origin', ORIGIN).send(custom).expect(200);
    const withCustom = { name: 'Épaules', exercises: [{ ...plan, exerciseId: CUSTOM }] };
    await ctx.owner.put(`/api/programs/${ID.program}`).set('Origin', ORIGIN).send(withCustom).expect(200);

    const { agent: friend } = await ctx.join('lea', await ctx.invite());
    expect((await friend.get('/api/exercises')).body).toEqual([]);
    // The owner's exercise can neither be used, nor changed, nor deleted by someone else.
    const FRIEND_PROGRAM = '4b9a6c1e-8f0d-4a4e-9a51-0c8f6f0e7a10';
    expect((await friend.put(`/api/programs/${FRIEND_PROGRAM}`).set('Origin', ORIGIN).send(withCustom)).body.error).toBe('UNKNOWN_EXERCISE');
    await friend.put(`/api/exercises/${CUSTOM}`).set('Origin', ORIGIN).send({ ...custom, name: 'Piraté' }).expect(404);
    await friend.delete(`/api/exercises/${CUSTOM}`).set('Origin', ORIGIN).expect(404);

    // Still used by the owner's program: not deletable until the program no longer uses it.
    await ctx.owner.delete(`/api/exercises/${CUSTOM}`).set('Origin', ORIGIN).expect(409);
    await ctx.owner.put(`/api/programs/${ID.program}`).set('Origin', ORIGIN).send(program).expect(200);
    await ctx.owner.delete(`/api/exercises/${CUSTOM}`).set('Origin', ORIGIN).expect(204);
    expect((await ctx.owner.get('/api/exercises')).body).toEqual([]);
  });
});

describe('import of workouts in batches', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });
  const at = (n: number) => `2${String(n).padStart(7, '0')}-0000-4000-8000-000000000000`;

  it('saves a batch, replaces it on a second import, and never touches another user’s workout', async () => {
    const batch = [1, 2, 3].map(n => ({ id: at(n), workout }));
    expect((await ctx.owner.post('/api/import/workouts').set('Origin', ORIGIN).send({ workouts: batch }).expect(200)).body).toEqual({ saved: 3 });
    expect((await ctx.owner.post('/api/import/workouts').set('Origin', ORIGIN).send({ workouts: batch }).expect(200)).body).toEqual({ saved: 3 });
    expect((await ctx.owner.get('/api/workouts')).body).toHaveLength(3);

    const { agent: friend } = await ctx.join('lea', await ctx.invite());
    const overlapping = [{ id: at(1), workout: { ...workout, programName: 'Piraté' } }, { id: at(9), workout }];
    expect((await friend.post('/api/import/workouts').set('Origin', ORIGIN).send({ workouts: overlapping }).expect(200)).body).toEqual({ saved: 1 });
    expect((await ctx.owner.get('/api/workouts')).body.map((w: { programName: string }) => w.programName)).not.toContain('Piraté');
  });

  it('refuses batches over 50 workouts and other users’ custom exercises', async () => {
    const tooMany = Array.from({ length: 51 }, (_, n) => ({ id: at(n), workout }));
    await ctx.owner.post('/api/import/workouts').set('Origin', ORIGIN).send({ workouts: tooMany }).expect(400);
    const foreign = { ...workout, exercises: [{ plan: { ...plan, exerciseId: 'custom-3f2b6c1e-8f0d-4a4e-9a51-0c8f6f0e7a10' }, sets: [{ weight: 10, reps: 10 }] }] };
    expect((await ctx.owner.post('/api/import/workouts').set('Origin', ORIGIN).send({ workouts: [{ id: at(1), workout: foreign }] })).body.error).toBe('UNKNOWN_EXERCISE');
  });
});
