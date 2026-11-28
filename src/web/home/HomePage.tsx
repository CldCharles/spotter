import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CloudOff, LogOut, Play } from 'lucide-react';
import type { Program } from '../../shared/schemas';
import { useAuth } from '../auth/AuthContext';
import { Button, buttonClass } from '../components/Button';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { useResource } from '../lib/useResource';
import { loadPrograms } from '../programs/loadPrograms';
import { useWorkout } from '../workout/WorkoutContext';

// Starting point: resume the workout in progress, or start one of the programs.

export function HomePage() {
  const { workout, pendingCount, sync } = useWorkout();
  const { logout } = useAuth();

  return (
    <>
      <PageHeader
        title="Spotter"
        subtitle="Gymbox Sinchon 1"
        action={<button type="button" aria-label="Se déconnecter" onClick={() => { if (window.confirm('Se déconnecter ?')) void logout(); }} className="grid size-12 place-items-center text-muted"><LogOut size={20} /></button>}
      />

      {pendingCount > 0 && (
        <button type="button" onClick={() => void sync()} className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left text-sm">
          <CloudOff size={20} className="shrink-0 text-muted" aria-hidden />
          <span>{pendingCount} séance(s) pas encore envoyée(s). Envoi automatique au retour du réseau, ou touche pour réessayer.</span>
        </button>
      )}

      {workout ? (
        <section className="space-y-3 rounded-2xl bg-surface p-4">
          <p className="text-sm text-muted">Séance en cours</p>
          <h2 className="text-xl font-semibold">{workout.programName}</h2>
          <Link to="/seance" className={buttonClass('primary', 'w-full')}><Play size={20} /> Reprendre</Link>
        </section>
      ) : (
        <ProgramLauncher />
      )}
    </>
  );
}

function ProgramLauncher() {
  const { resource, reload } = useResource(loadPrograms);
  const { start } = useWorkout();
  const navigate = useNavigate();
  const [starting, setStarting] = useState<string | null>(null);

  async function launch(program: Program) {
    setStarting(program.id);
    await start(program);
    navigate('/seance');
  }

  if (resource.status === 'loading') return <Message>Chargement…</Message>;
  if (resource.status === 'error') return <LoadError error={resource.error} onRetry={reload} />;
  if (resource.data.length === 0) {
    return (
      <div className="space-y-3">
        <Message>Crée un programme pour lancer ta première séance.</Message>
        <Link to="/programmes/nouveau" className={buttonClass('primary', 'w-full')}>Créer un programme</Link>
      </div>
    );
  }

  return (
    <section className="space-y-2">
      <h2 className="text-sm text-muted">Démarrer une séance</h2>
      <ul className="space-y-2">
        {resource.data.map(program => (
          <li key={program.id}>
            <Button className="w-full justify-between !rounded-2xl !p-4" disabled={starting !== null} onClick={() => launch(program)}>
              <span className="text-left">
                <span className="block font-medium">{program.name}</span>
                <span className="text-sm text-muted">{program.exercises.length} exercices</span>
              </span>
              <Play size={20} className="text-accent" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
