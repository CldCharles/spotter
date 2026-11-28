import { Trash2 } from 'lucide-react';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import { useResource } from '../lib/useResource';
import { useWorkout } from '../workout/WorkoutContext';
import { WorkoutSummary } from './WorkoutSummary';

const minutesBetween = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 60000);

export function HistoryPage() {
  const { resource, reload } = useResource(api.workouts);
  const { pendingCount } = useWorkout();

  async function remove(id: string) {
    if (!window.confirm('Supprimer cette séance de l’historique ?')) return;
    await api.deleteWorkout(id).catch(() => undefined);
    await reload();
  }

  return (
    <>
      <PageHeader title="Historique" />
      {pendingCount > 0 && <p className="mb-3 text-sm text-muted">{pendingCount} séance(s) en attente d’envoi : elles apparaîtront ici une fois en ligne.</p>}
      {resource.status === 'loading' && <Message>Chargement…</Message>}
      {resource.status === 'error' && <LoadError error={resource.error} onRetry={reload} />}
      {resource.status === 'ready' && resource.data.length === 0 && <Message>Aucune séance terminée pour l’instant.</Message>}
      {resource.status === 'ready' && (
        <ul className="space-y-3">
          {resource.data.map(workout => (
            <li key={workout.id} className="space-y-3 rounded-2xl bg-surface p-4">
              <header className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">{workout.programName}</h2>
                  <p className="text-sm text-muted first-letter:uppercase">
                    {formatDate(workout.finishedAt)} · {minutesBetween(workout.startedAt, workout.finishedAt)} min
                  </p>
                </div>
                <button type="button" aria-label="Supprimer la séance" onClick={() => remove(workout.id)} className="-m-2 grid size-11 place-items-center text-muted">
                  <Trash2 size={18} />
                </button>
              </header>
              <WorkoutSummary workout={workout} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
