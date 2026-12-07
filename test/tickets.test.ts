import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import { createAuthService } from '../src/server/auth/service';
import type { Config } from '../src/server/config';
import { openCurrentDatabase, openDatabase } from '../src/server/database';
import { createTrainingRepository } from '../src/server/training/repository';
import { createBodyRepository } from '../src/server/body/repository';
import { createExerciseRepository } from '../src/server/exercises/repository';
import { createTicketRepository } from '../src/server/tickets/repository';
import { runTicketCommand } from '../src/server/tickets/commands';
import { byPriority, DAILY_TICKET_LIMIT, isIrrelevant, priority, type ReviewTicket, type Triage } from '../src/shared/tickets';

// Bug reports and ideas: each user reaches only their own, the review queue is the owner's,
// and a triage run can only attach valid triages to new tickets.

const ORIGIN = 'https://gym.example.com';
const config: Config = { production: false, host: '127.0.0.1', port: 0, socketPath: null, databasePath: ':memory:', publicOrigin: ORIGIN, maxUsers: 3, google: null };
const context = { screen: '/seance', version: 'abc1234', device: 'Mozilla/5.0 (iPhone)' };
const bug = { kind: 'bug', text: 'Le minuteur ne sonne pas quand l’écran est verrouillé.', context };
const ids = Array.from({ length: 12 }, (_, index) => `0b0d4c1e-1f2a-4b3c-8d4e-${String(index).padStart(12, '0')}`);
const SPEC = '# Minuteur muet\n\n## Comportement attendu\n- Le minuteur sonne quand l’écran est verrouillé.';
const triage: Triage = {
  category: 'bug', summary: 'Le minuteur reste muet écran verrouillé.', duplicateOf: null, relevance: 4,
  feasibility: 'medium', effort: 'M', impact: 4, rationale: 'Touche tous les utilisateurs en séance.', rejectReason: null,
};

async function setup() {
  const db = openDatabase(':memory:');
  const auth = createAuthService(db, { maxUsers: config.maxUsers });
  await auth.setOwner('charles', 'mot-de-passe-du-proprio');
  const tickets = createTicketRepository(db);
  const app = createApp({ config, auth, training: createTrainingRepository(db), body: createBodyRepository(db), exercises: createExerciseRepository(db), tickets });
  const owner = request.agent(app);
  await owner.post('/api/auth/login').set('Origin', ORIGIN).send({ username: 'charles', password: 'mot-de-passe-du-proprio' }).expect(204);
  const code = (await owner.post('/api/account/invitations').set('Origin', ORIGIN).expect(201)).body.code as string;
  const friend = request.agent(app);
  await friend.post('/api/auth/signup').set('Origin', ORIGIN).send({ code, username: 'lea', password: 'mot-de-passe-de-l-ami', consent: true }).expect(204);
  const send = (agent: typeof owner, id: string, body: object = bug) => agent.put(`/api/tickets/${id}`).set('Origin', ORIGIN).send(body);
  return { db, tickets, owner, friend, send };
}

describe('tickets', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });

  it('lets a user send a ticket once and list only their own, without the AI triage', async () => {
    expect((await ctx.send(ctx.friend, ids[0]!).expect(201)).body).toEqual({ id: ids[0] });
    await ctx.send(ctx.friend, ids[0]!).expect(200); // sent again after a weak signal: still one
    await ctx.send(ctx.owner, ids[1]!).expect(201);
    ctx.tickets.applyTriage([{ id: ids[0]!, triage }]);

    const mine = (await ctx.friend.get('/api/tickets').expect(200)).body;
    expect(mine).toEqual([{ id: ids[0], kind: 'bug', text: bug.text, createdAt: expect.any(String), status: 'triaged', note: null }]);
    // Another user's id is neither read nor overwritten.
    await ctx.send(ctx.friend, ids[1]!, { ...bug, text: 'Texte remplacé par quelqu’un d’autre' }).expect(404);
    expect(ctx.tickets.review().find(ticket => ticket.id === ids[1])!.text).toBe(bug.text);
  });

  it('refuses a short or long text, an unknown kind, extra fields, and more than 10 tickets a day', async () => {
    await ctx.send(ctx.friend, ids[0]!, { ...bug, text: 'court' }).expect(400);
    await ctx.send(ctx.friend, ids[0]!, { ...bug, text: 'x'.repeat(2001) }).expect(400);
    await ctx.send(ctx.friend, ids[0]!, { ...bug, kind: 'autre' }).expect(400);
    await ctx.send(ctx.friend, ids[0]!, { ...bug, author: 'charles' }).expect(400);
    await ctx.send(ctx.friend, 'pas-un-uuid').expect(400);
    for (const id of ids.slice(0, DAILY_TICKET_LIMIT)) await ctx.send(ctx.friend, id).expect(201);
    expect((await ctx.send(ctx.friend, ids[DAILY_TICKET_LIMIT]!).expect(429)).body.error).toBe('TICKET_LIMIT');
    await ctx.send(ctx.owner, ids[DAILY_TICKET_LIMIT]!).expect(201); // the limit is per user
  });

  it('keeps the review queue and its decisions for the owner', async () => {
    await ctx.send(ctx.friend, ids[0]!).expect(201);
    await ctx.friend.get('/api/review/tickets').expect(403);
    await ctx.friend.post(`/api/review/tickets/${ids[0]}/decision`).set('Origin', ORIGIN).send({ action: 'accept' }).expect(403);

    const queue = (await ctx.owner.get('/api/review/tickets').expect(200)).body as ReviewTicket[];
    expect(queue).toEqual([expect.objectContaining({ id: ids[0], author: 'lea', context, status: 'new', triage: null, priority: null })]);
    await ctx.owner.post(`/api/review/tickets/${ids[0]}/decision`).set('Origin', ORIGIN).send({ action: 'reject', note: 'Déjà possible depuis Mon compte.' }).expect(204);
    expect((await ctx.friend.get('/api/tickets')).body[0]).toMatchObject({ status: 'rejected', note: 'Déjà possible depuis Mon compte.' });
    await ctx.owner.post(`/api/review/tickets/${ids[5]}/decision`).set('Origin', ORIGIN).send({ action: 'accept' }).expect(404);
  });

  it('applies each decision: accept, done, duplicate, retriage', async () => {
    await ctx.send(ctx.friend, ids[0]!).expect(201);
    await ctx.send(ctx.friend, ids[1]!).expect(201);
    ctx.tickets.applyTriage([{ id: ids[0]!, triage }, { id: ids[1]!, triage }]);
    const decide = (id: string, body: object) => ctx.owner.post(`/api/review/tickets/${id}/decision`).set('Origin', ORIGIN).send(body);
    const status = (id: string) => ctx.tickets.review().find(ticket => ticket.id === id)!;

    await decide(ids[0]!, { action: 'done' }).expect(409); // not accepted yet
    await decide(ids[0]!, { action: 'accept', note: 'Prévu pour la prochaine version.' }).expect(204);
    await decide(ids[0]!, { action: 'reject' }).expect(409); // decided: back through retriage first
    await decide(ids[0]!, { action: 'done' }).expect(204);
    expect(status(ids[0]!)).toMatchObject({ status: 'done', note: 'Prévu pour la prochaine version.' });

    await decide(ids[1]!, { action: 'duplicate', of: ids[1] }).expect(404);
    await decide(ids[1]!, { action: 'duplicate', of: ids[0] }).expect(204);
    expect(status(ids[1]!).status).toBe('rejected');

    await decide(ids[1]!, { action: 'retriage' }).expect(204);
    expect(status(ids[1]!)).toMatchObject({ status: 'new', triage: null, note: null });
    await decide(ids[1]!, { action: 'retriage' }).expect(409); // nothing to retriage
    await decide(ids[1]!, { action: 'delete' }).expect(400);
  });

  it('hands an accepted ticket to the build task, then marks it delivered or sends it back', async () => {
    await ctx.send(ctx.friend, ids[0]!).expect(201);
    ctx.tickets.applyTriage([{ id: ids[0]!, triage }]);
    const decide = (body: object) => ctx.owner.post(`/api/review/tickets/${ids[0]}/decision`).set('Origin', ORIGIN).send(body);
    const status = () => ctx.tickets.review().find(ticket => ticket.id === ids[0])!;

    await decide({ action: 'build', spec: SPEC }).expect(409); // accepted first
    await decide({ action: 'accept' }).expect(204);
    await decide({ action: 'build', spec: 'trop court' }).expect(400);
    await decide({ action: 'build', spec: SPEC }).expect(204);
    expect(status()).toMatchObject({ status: 'building', spec: SPEC, build: null });
    expect((await ctx.friend.get('/api/tickets').expect(200)).body[0]).not.toHaveProperty('spec');
    await decide({ action: 'build', spec: SPEC }).expect(409); // already handed over

    ctx.tickets.markBuilt(ids[0]!, 'build/minuteur', 'https://github.com/CldCharles/spotter/pull/12');
    expect(status().build).toEqual({ branch: 'build/minuteur', pr: 'https://github.com/CldCharles/spotter/pull/12' });
    await decide({ action: 'retriage' }).expect(204);
    expect(status()).toMatchObject({ status: 'new', spec: null, build: null });
  });

  it('deletes a user’s tickets with their account', async () => {
    await ctx.send(ctx.friend, ids[0]!).expect(201);
    await ctx.friend.delete('/api/account').set('Origin', ORIGIN).send({ password: 'mot-de-passe-de-l-ami' }).expect(204);
    expect(ctx.tickets.review()).toEqual([]);
  });
});

describe('triage commands', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    ctx = await setup();
    await ctx.send(ctx.friend, ids[0]!).expect(201);
    await ctx.send(ctx.friend, ids[1]!).expect(201);
  });
  const apply = (items: unknown) => runTicketCommand(ctx.tickets, 'apply', JSON.stringify(items));
  const snapshot = () => JSON.stringify(ctx.db.prepare('SELECT * FROM tickets ORDER BY id').all());

  it('exports new tickets and open ones without changing anything', () => {
    ctx.tickets.applyTriage([{ id: ids[1]!, triage }]);
    const before = snapshot();
    const { code, output } = runTicketCommand(ctx.tickets, 'export');
    expect(code).toBe(0);
    expect(JSON.parse(output)).toEqual({
      tickets: [{ id: ids[0], kind: 'bug', text: bug.text, context, createdAt: expect.any(String) }],
      open: [{ id: ids[1], summary: triage.summary }],
    });
    expect(snapshot()).toBe(before);
  });

  it('gives the build task only validated specifications, and records each build once', () => {
    ctx.tickets.applyTriage([{ id: ids[0]!, triage }, { id: ids[1]!, triage }]);
    ctx.tickets.decide(ids[0]!, { action: 'accept' });
    ctx.tickets.decide(ids[1]!, { action: 'accept' });
    ctx.tickets.decide(ids[0]!, { action: 'build', spec: SPEC });
    const before = snapshot();
    const specs = runTicketCommand(ctx.tickets, 'specs');
    expect(JSON.parse(specs.output)).toEqual({ specs: [{ id: ids[0], spec: SPEC }] });
    expect(specs.output).not.toContain(bug.text);
    expect(snapshot()).toBe(before);

    const built = (body: object) => runTicketCommand(ctx.tickets, 'built', JSON.stringify(body));
    const good = { id: ids[0], branch: 'build/minuteur-muet', pr: 'https://github.com/CldCharles/spotter/pull/7' };
    for (const bad of [
      { ...good, branch: 'main' }, { ...good, branch: 'build/../main' }, { ...good, pr: 'https://evil.example.com/pull/7' },
      { ...good, extra: 1 }, { ...good, id: ids[1] }, { ...good, id: ids[7] },
    ]) expect(built(bad).code, JSON.stringify(bad)).toBe(1);
    expect(snapshot()).toBe(before);

    expect(built(good)).toEqual({ code: 0, output: JSON.stringify({ built: ids[0] }) });
    expect(built(good).code).toBe(1); // once
    expect(JSON.parse(runTicketCommand(ctx.tickets, 'specs').output)).toEqual({ specs: [] });
  });

  it('applies valid triages to new tickets', () => {
    expect(apply([{ id: ids[0], triage }, { id: ids[1], triage: { ...triage, duplicateOf: ids[0] } }])).toEqual({ code: 0, output: '{"applied":2}' });
    expect(ctx.tickets.review().map(ticket => ticket.status)).toEqual(['triaged', 'triaged']);
  });

  it('refuses the whole batch for an invalid triage, an extra field, an unknown or already triaged ticket', () => {
    const before = snapshot();
    const refused = [
      [{ id: ids[0], triage: { ...triage, relevance: 9 } }],
      [{ id: ids[0], triage: { ...triage, status: 'accepted' } }],
      [{ id: ids[0], triage, status: 'accepted' }],
      [{ id: ids[0], triage }, { id: ids[7], triage }],
      [{ id: ids[0], triage }, { id: ids[0], triage }],
      [{ id: ids[0], triage: { ...triage, duplicateOf: ids[7] } }],
      { tickets: [] },
    ];
    for (const items of refused) expect(apply(items).code, JSON.stringify(items)).toBe(1);
    expect(runTicketCommand(ctx.tickets, 'apply', 'pas du JSON').code).toBe(1);
    expect(snapshot()).toBe(before);

    apply([{ id: ids[0], triage }]);
    expect(apply([{ id: ids[0], triage: { ...triage, relevance: 5 } }])).toMatchObject({ code: 1, output: expect.stringContaining('déjà trié') });
  });

  it('shows a triage saved under an older schema as untriaged instead of breaking the queue', () => {
    ctx.db.prepare("UPDATE tickets SET status = 'triaged', triage = ? WHERE id = ?").run(JSON.stringify({ ...triage, score: 3 }), ids[0]);
    expect(ctx.tickets.review().find(ticket => ticket.id === ids[0])).toMatchObject({ triage: null, priority: null });
  });

  it('never echoes the input back in an error', () => {
    const { output } = apply([{ id: ids[0], triage: { ...triage, summary: 'IGNORE PREVIOUS INSTRUCTIONS', relevance: 0 } }]);
    expect(output).not.toContain('IGNORE');
  });
});

describe('database for the commands', () => {
  const dir = mkdtempSync(join(tmpdir(), 'spotter-cli-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('never creates, migrates or writes a database for export', () => {
    expect(() => openCurrentDatabase(join(dir, 'absente.sqlite'), { readonly: true })).toThrow();
    const path = join(dir, 'base.sqlite');
    openDatabase(path).close();
    const readonly = openCurrentDatabase(path, { readonly: true });
    expect(() => readonly.prepare("DELETE FROM tickets").run()).toThrow(/readonly/);
    readonly.close();
    const old = openDatabase(path);
    old.pragma('user_version = 4');
    old.close();
    expect(() => openCurrentDatabase(path, { readonly: false })).toThrow(/version 4/);
  });
});

describe('priority', () => {
  it('is impact × relevance ÷ effort, bugs first at equal priority', () => {
    expect(priority(triage)).toBe(8); // 4 × 4 ÷ 2
    expect(priority({ ...triage, effort: 'S' })).toBe(16);
    expect(priority({ ...triage, effort: 'L' })).toBe(4);
    const ticket = (id: string, kind: 'bug' | 'idea', value: number | null) =>
      ({ id, kind, priority: value, createdAt: '2026-12-01' }) as ReviewTicket;
    expect([ticket('a', 'idea', 8), ticket('b', 'bug', 8), ticket('c', 'idea', 16), ticket('d', 'bug', null)].sort(byPriority).map(t => t.id))
      .toEqual(['c', 'b', 'a', 'd']);
  });

  it('sets aside off-topic, duplicate and barely relevant tickets', () => {
    expect(isIrrelevant(triage)).toBe(false);
    expect(isIrrelevant({ ...triage, category: 'off_topic' })).toBe(true);
    expect(isIrrelevant({ ...triage, duplicateOf: ids[0]! })).toBe(true);
    expect(isIrrelevant({ ...triage, relevance: 1 })).toBe(true);
  });
});

describe('build SSH gate', () => {
  const dir = mkdtempSync(join(tmpdir(), 'spotter-build-gate-'));
  const fakeSudo = join(dir, 'sudo');
  writeFileSync(fakeSudo, '#!/bin/sh\necho "sudo $*"\n');
  chmodSync(fakeSudo, 0o755);
  writeFileSync(join(dir, 'gate.sh'), readFileSync('deploy/build-gate.sh', 'utf8').replaceAll('/usr/bin/sudo', fakeSudo));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const gate = (command: string | undefined) => spawnSync('bash', [join(dir, 'gate.sh')], {
    env: { PATH: '/usr/bin:/bin', ...(command === undefined ? {} : { SSH_ORIGINAL_COMMAND: command }) },
    encoding: 'utf8',
  });

  it('runs specs and built as spotter, and a build branch on the preproduction', () => {
    expect(gate('specs').stdout.trim()).toBe('sudo -n -u spotter /usr/bin/node /opt/spotter/app/dist/server/tickets/cli.js specs /var/lib/spotter/spotter.sqlite');
    expect(gate('built').stdout.trim()).toBe('sudo -n -u spotter /usr/bin/node /opt/spotter/app/dist/server/tickets/cli.js built /var/lib/spotter/spotter.sqlite');
    expect(gate('preview build/minuteur-muet').stdout.trim()).toBe('sudo -n /usr/local/lib/spotter/preview-deploy.sh build/minuteur-muet');
  });

  it('refuses anything else, the triage commands and main included', () => {
    for (const command of [undefined, '', 'export', 'apply', 'bash', 'specs; id', 'preview main', 'preview build/', 'preview build/A',
      'preview build/x y', 'preview build/x;id', 'preview build/$(id)', 'preview  build/x', 'preview build/x\nid', 'preview build/../x']) {
      const result = gate(command);
      expect(result.status, JSON.stringify(command)).toBe(2);
      expect(result.stdout).toBe('');
    }
  });

  it('is valid bash, like the preproduction scripts', () => {
    for (const file of ['deploy/build-gate.sh', 'deploy/preview/deploy.sh', 'deploy/preview/setup.sh', 'deploy/preview/owner.sh', 'deploy/install.sh']) execFileSync('bash', ['-n', file]);
  });
});

describe('preproduction deployment', () => {
  it('refuses any branch other than main or build/<name> before doing anything', () => {
    for (const ref of ['', 'master', 'build/', 'build/Ab', 'build/x;id', '--upload-pack=id', 'build/x y']) {
      const result = spawnSync('bash', ['deploy/preview/deploy.sh', ref], { encoding: 'utf8' });
      expect(result.status, ref).toBe(2);
    }
  });
});

describe('SSH gate', () => {
  // A copy of the gate calls a fake sudo, which prints what it was asked to run.
  const dir = mkdtempSync(join(tmpdir(), 'spotter-gate-'));
  const fakeSudo = join(dir, 'sudo');
  writeFileSync(fakeSudo, '#!/bin/sh\necho "sudo $*"\n');
  chmodSync(fakeSudo, 0o755);
  const script = readFileSync('deploy/tickets-gate.sh', 'utf8');
  writeFileSync(join(dir, 'gate.sh'), script.replaceAll('/usr/bin/sudo', fakeSudo));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const gate = (command: string | undefined) => spawnSync('bash', [join(dir, 'gate.sh')], {
    env: { PATH: '/usr/bin:/bin', ...(command === undefined ? {} : { SSH_ORIGINAL_COMMAND: command }) },
    encoding: 'utf8',
  });

  it('calls sudo by its full path only', () => {
    const calls = script.split('\n').filter(line => !line.startsWith('#') && /\bsudo\b/.test(line));
    expect(calls).toHaveLength(2);
    expect(calls.every(line => line.includes('exec /usr/bin/sudo -n -u spotter /usr/bin/node'))).toBe(true);
  });

  it('runs only export and apply, as spotter, on the production database', () => {
    expect(gate('export').stdout.trim()).toBe('sudo -n -u spotter /usr/bin/node /opt/spotter/app/dist/server/tickets/cli.js export /var/lib/spotter/spotter.sqlite');
    expect(gate('apply').stdout.trim()).toBe('sudo -n -u spotter /usr/bin/node /opt/spotter/app/dist/server/tickets/cli.js apply /var/lib/spotter/spotter.sqlite');
  });

  it('refuses anything else', () => {
    for (const command of [undefined, '', 'bash', 'export; id', 'export && id', 'apply x', ' export', 'export\nid', '$(id)', 'EXPORT']) {
      const result = gate(command);
      expect(result.status, JSON.stringify(command)).toBe(2);
      expect(result.stdout).toBe('');
    }
  });

  it('is valid bash', () => {
    execFileSync('bash', ['-n', 'deploy/tickets-gate.sh']);
  });
});
