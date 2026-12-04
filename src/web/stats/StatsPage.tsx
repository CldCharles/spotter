import { useState } from 'react';
import { Trophy } from 'lucide-react';
import { useExercises } from '../exercises/ExercisesContext';
import type { Workout } from '../../shared/schemas';
import { exerciseProgress, localDateKey, personalRecords, startOfWeek, workoutsPerWeek } from '../../shared/stats';
import { Card, Tile } from '../components/Card';
import { LineChart } from '../components/LineChart';
import { LoadError } from '../components/LoadError';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api } from '../lib/api';
import { formatLoad, formatWeight } from '../lib/format';
import { useResource } from '../lib/useResource';
import { WeeklyBars } from './WeeklyBars';

const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

export function StatsPage() {
  const { resource, reload } = useResource(api.workouts);

  return (
    <>
      <PageHeader title="Stats" />
      {resource.status === 'loading' && <Message>Chargement…</Message>}
      {resource.status === 'error' && <LoadError error={resource.error} onRetry={reload} />}
      {resource.status === 'ready' && resource.data.length === 0 && <Message>Les stats apparaîtront après ta première séance.</Message>}
      {resource.status === 'ready' && resource.data.length > 0 && <Stats workouts={resource.data} />}
    </>
  );
}

function Stats({ workouts }: { workouts: Workout[] }) {
  const { find, equipmentOf } = useExercises();
  const exerciseName = (id: string) => find(id)?.name ?? id;
  const today = new Date();
  const thisWeek = localDateKey(startOfWeek(today));
  const thisMonth = localDateKey(today).slice(0, 7);
  const records = personalRecords(workouts);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Tile label="Cette semaine" value={workouts.filter(w => localDateKey(startOfWeek(new Date(w.finishedAt))) === thisWeek).length} />
        <Tile label="Ce mois" value={workouts.filter(w => localDateKey(w.finishedAt).startsWith(thisMonth)).length} />
        <Tile label="Au total" value={workouts.length} />
      </div>

      <Card title="Séances par semaine">
        <WeeklyBars weeks={workoutsPerWeek(workouts, 8, today)} />
      </Card>

      <ExerciseProgress workouts={workouts} exerciseIds={records.map(r => r.exerciseId)} />

      <Card title="Records personnels">
        <ul className="divide-y divide-line">
          {records.map(record => (
            <li key={record.exerciseId} className="flex items-center gap-3 py-2 text-sm">
              <Trophy size={16} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{exerciseName(record.exerciseId)}</span>
              <span className="shrink-0 text-right tabular-nums">
                {formatLoad(record.set.weight, equipmentOf(record.exerciseId) === 'bodyweight')} × {record.set.reps}
                <span className="block text-xs text-muted">{shortDate.format(new Date(record.date))}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Progress curve of one exercise, chosen in a list of the exercises already done. */
function ExerciseProgress({ workouts, exerciseIds }: { workouts: Workout[]; exerciseIds: string[] }) {
  const { find, equipmentOf } = useExercises();
  const exerciseName = (id: string) => find(id)?.name ?? id;
  const [exerciseId, setExerciseId] = useState(exerciseIds[0] ?? '');
  const points = exerciseProgress(workouts, exerciseId);
  // Reps only for bodyweight work without extra load; weighted pull-ups get an estimated 1RM.
  const bodyweight = equipmentOf(exerciseId) === 'bodyweight' && points.every(point => point.set.weight === 0);
  const unit = bodyweight ? 'répétitions max' : '1RM estimé';

  return (
    <Card title="Progression">
      <select
        value={exerciseId}
        onChange={event => setExerciseId(event.target.value)}
        aria-label="Exercice"
        className="mb-3 min-h-12 w-full rounded-xl bg-raised px-3"
      >
        {[...exerciseIds].sort((a, b) => exerciseName(a).localeCompare(exerciseName(b), 'fr')).map(id => (
          <option key={id} value={id}>{exerciseName(id)}</option>
        ))}
      </select>
      <p className="mb-2 text-xs text-muted">
        {bodyweight ? 'Meilleure série de chaque séance, en répétitions.' : 'Charge que tu pourrais soulever une fois, estimée à partir de ta meilleure série de chaque séance.'}
      </p>
      <LineChart
        title={unit}
        points={points.map(p => ({ label: shortDate.format(new Date(p.date)), value: p.value }))}
        format={value => (bodyweight ? `${Math.round(value)} rép.` : formatWeight(value))}
      />
    </Card>
  );
}

