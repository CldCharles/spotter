import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CloudOff, Play, UserRound } from 'lucide-react';
import type { Program } from '../../shared/schemas';
import { Avatar } from '../components/Avatar';
import { buttonClass } from '../components/Button';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { countExercises } from '../lib/format';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { GYMS } from '../../shared/catalog';
import { api } from '../lib/api';
import { TrainingCalendar } from '../calendar/TrainingCalendar';
import { loadPrograms } from '../programs/loadPrograms';
import { useWorkout } from '../workout/WorkoutContext';
import { useI18n } from '../i18n/LanguageContext';

// Starting point: the training calendar, then resume the workout in progress or start one.

export function HomePage() {
  const { workout, pendingCount, sync } = useWorkout();
  const { state } = useAuth();
  const { t } = useI18n();

  return (
    <>
      <PageHeader
        title="Spotter"
        subtitle={state.status === 'signed-in' && state.user.gym ? GYMS[state.user.gym] : t.home.tagline}
        leading={<Avatar pose="wave" className="-my-2 size-16 shrink-0" />}
        action={<Link to="/compte" aria-label={t.account.title} className="grid size-12 place-items-center text-muted"><UserRound size={22} /></Link>}
      />

      {pendingCount > 0 && (
        <button type="button" onClick={() => void sync()} className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left text-sm">
          <CloudOff size={20} className="shrink-0 text-muted" aria-hidden />
          <span>{t.home.pending(pendingCount)}</span>
        </button>
      )}

      {workout && (
        <section className="mb-6 space-y-3 rounded-2xl bg-surface p-4">
          <p className="text-sm text-muted">{t.home.inProgress}</p>
          <h2 className="text-xl font-semibold">{workout.programName}</h2>
          <Link to="/seance" className={buttonClass('primary', 'w-full')}><Play size={20} /> {t.home.resume}</Link>
        </section>
      )}

      <WorkoutCalendar />

      {!workout && <ProgramLauncher />}

      <p className="mt-8 text-center text-sm">
        <Link to="/signaler" className="inline-flex min-h-11 items-center px-2 text-muted underline">{t.home.feedback}</Link>
      </p>
    </>
  );
}

function WorkoutCalendar() {
  const { resource, reload } = useResource(api.workouts);
  const { t } = useI18n();

  async function remove(id: string) {
    if (!window.confirm(t.home.confirmDelete)) return;
    await api.deleteWorkout(id).catch(() => undefined);
    await reload();
  }

  if (resource.status === 'loading') return <Message>{t.common.loading}</Message>;
  if (resource.status === 'error') return <LoadError error={resource.error} onRetry={reload} />;
  return <TrainingCalendar workouts={resource.data} onDelete={remove} />;
}

function ProgramLauncher() {
  const { resource, reload } = useResource(loadPrograms);
  const { start } = useWorkout();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [starting, setStarting] = useState<string | null>(null);

  async function launch(program: Program) {
    setStarting(program.id);
    await start(program);
    navigate('/seance');
  }

  if (resource.status === 'loading') return <Message>{t.common.loading}</Message>;
  if (resource.status === 'error') return <LoadError error={resource.error} onRetry={reload} />;
  if (resource.data.length === 0) {
    return (
      <div className="mt-6 space-y-3">
        <Message>{t.home.noProgram}</Message>
        <Link to="/programmes/nouveau" className={buttonClass('primary', 'w-full')}>{t.home.createProgram}</Link>
      </div>
    );
  }

  return (
    <section className="mt-6 space-y-2">
      <h2 className="text-sm text-muted">{t.home.start}</h2>
      <ul className="space-y-2">
        {resource.data.map(program => (
          <li key={program.id}>
            <button
              type="button"
              disabled={starting !== null}
              onClick={() => launch(program)}
              className="flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left active:bg-raised disabled:opacity-40"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{program.name}</span>
                <span className="text-sm text-muted">{countExercises(program.exercises.length)}</span>
              </span>
              <Play size={20} className="shrink-0 text-accent" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
