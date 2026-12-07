import { existsSync, readFileSync } from 'node:fs';
import { openDatabase, type Db } from '../database.js';
import { createTrainingRepository } from '../training/repository.js';
import { createBodyRepository } from '../body/repository.js';
import { createTicketRepository } from '../tickets/repository.js';
import type { PlannedExercise, ProgramInput } from '../../shared/schemas.js';

// Preproduction database: fictional data only, rebuilt at every preview deployment.
//
//   node dist/server/preview/seed.js <new database> <owner file>
//
// The owner account (username and password hash) comes from /etc/spotter-preview/owner.json,
// written by deploy/preview/owner.sh with the reviewed production code: no password is ever in
// the repository, and a branch cannot change it. Everything else is made up: programs, two
// months of workouts, measurements and a few tickets.

const DAY = 24 * 60 * 60 * 1000;

const PUSH: PlannedExercise[] = [
  { exerciseId: 'barbell-bench-press', sets: 3, repsMin: 6, repsMax: 10, restSeconds: 150 },
  { exerciseId: 'dumbbell-incline-press', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 },
  { exerciseId: 'dumbbell-lateral-raise', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 },
  { exerciseId: 'cable-triceps-pushdown', sets: 3, repsMin: 10, repsMax: 15, restSeconds: 60 },
];
const PULL: PlannedExercise[] = [
  { exerciseId: 'cable-lat-pulldown', sets: 3, repsMin: 8, repsMax: 12, restSeconds: 120 },
  { exerciseId: 'barbell-row', sets: 3, repsMin: 6, repsMax: 10, restSeconds: 150 },
  { exerciseId: 'cable-face-pull', sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 },
  { exerciseId: 'dumbbell-curl', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 60 },
];
const LEGS: PlannedExercise[] = [
  { exerciseId: 'barbell-squat', sets: 3, repsMin: 6, repsMax: 10, restSeconds: 180 },
  { exerciseId: 'barbell-romanian-deadlift', sets: 3, repsMin: 8, repsMax: 10, restSeconds: 150 },
  { exerciseId: 'dumbbell-lunge', sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 },
];
/** Starting loads (kg), rising slowly over the weeks. */
const START: Record<string, number> = {
  'barbell-bench-press': 60, 'dumbbell-incline-press': 20, 'dumbbell-lateral-raise': 8, 'cable-triceps-pushdown': 25,
  'cable-lat-pulldown': 50, 'barbell-row': 50, 'cable-face-pull': 20, 'dumbbell-curl': 12,
  'barbell-squat': 70, 'barbell-romanian-deadlift': 60, 'dumbbell-lunge': 14,
};

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

export interface PreviewOwner {
  username: string;
  password_hash: string;
}

/** The preview account chosen by the owner, or null before it was chosen. */
export function readOwner(path: string | undefined): PreviewOwner | null {
  if (!path || !existsSync(path)) return null;
  const owner = JSON.parse(readFileSync(path, 'utf8')) as Partial<PreviewOwner>;
  const valid = typeof owner.username === 'string' && /^[A-Za-z0-9._-]{3,32}$/.test(owner.username)
    && typeof owner.password_hash === 'string' && owner.password_hash.startsWith('scrypt-v1:');
  if (!valid) throw new Error(`${path} : compte de préproduction illisible.`);
  return { username: owner.username!, password_hash: owner.password_hash! };
}

export function seedPreview(db: Db, owner: PreviewOwner | null, now = Date.now()) {
  const at = new Date(now).toISOString();
  const username = owner?.username ?? 'testeur';
  // Before the owner chose the preview account, it exists but no password opens it.
  db.prepare("INSERT INTO users (id, username, password_hash, is_owner, created_at, consented_at, gym) VALUES (1, ?, ?, 1, ?, ?, 'gymbox-sinchon-1')")
    .run(username, owner?.password_hash ?? 'scrypt-v1:0:00', at, at);

  const training = createTrainingRepository(db);
  const programs: [string, ProgramInput][] = [
    [uuid(1), { name: 'Push', exercises: PUSH }],
    [uuid(2), { name: 'Pull', exercises: PULL }],
    [uuid(3), { name: 'Jambes', exercises: LEGS }],
  ];
  for (const [id, program] of programs) training.saveProgram(1, id, program);

  // Three workouts a week for eight weeks, ending yesterday.
  const workouts = [];
  for (let session = 0; session < 24; session++) {
    const [programId, program] = programs[session % 3]!;
    const start = new Date(now - (24 - session) * (7 / 3) * DAY);
    start.setUTCHours(9, 0, 0, 0);
    const week = Math.floor(session / 3);
    workouts.push({
      id: uuid(100 + session),
      workout: {
        programId,
        programName: program.name,
        startedAt: start.toISOString(),
        finishedAt: new Date(start.getTime() + 65 * 60 * 1000).toISOString(),
        exercises: program.exercises.map(plan => ({
          plan,
          sets: Array.from({ length: plan.sets }, (_, set) => ({
            weight: Math.round(((START[plan.exerciseId] ?? 20) * (1 + week * 0.02)) * 2) / 2,
            reps: Math.max(plan.repsMin, plan.repsMax - set - (week % 2)),
          })),
        })),
      },
    });
  }
  training.saveWorkouts(1, workouts);

  const body = createBodyRepository(db);
  body.saveProfile(1, { heightCm: 178, birthDate: '1994-05-12' });
  for (let week = 0; week < 8; week++) {
    const date = new Date(now - (8 - week) * 7 * DAY).toISOString().slice(0, 10);
    body.saveMeasurement(1, uuid(200 + week), { date, weightKg: 78 - week * 0.3, bodyFatPercent: 18 - week * 0.2, waistCm: 84 - week * 0.25 });
  }

  const tickets = createTicketRepository(db, () => new Date(now));
  const context = { screen: '/seance', version: 'preview', device: 'Données fictives' };
  tickets.create(1, uuid(300), { kind: 'bug', text: 'Exemple fictif : le minuteur de repos ne sonne pas quand l’écran est verrouillé.', context });
  tickets.create(1, uuid(301), { kind: 'idea', text: 'Exemple fictif : pouvoir noter un commentaire sur une série.', context });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [target, ownerFile] = process.argv.slice(2);
  if (!target) throw new Error('Usage : node seed.js <nouvelle base> <fichier du compte>');
  if (existsSync(target)) throw new Error(`${target} existe déjà : la base de préproduction est toujours recréée.`);
  const owner = readOwner(ownerFile);
  const db = openDatabase(target);
  db.transaction(() => seedPreview(db, owner))();
  db.close();
  console.log(owner ? `Données fictives créées, compte « ${owner.username} ».` : 'Données fictives créées. Choisir le compte : deploy/preview/owner.sh');
}
