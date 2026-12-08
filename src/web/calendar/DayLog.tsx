import { Trash2 } from 'lucide-react';
import type { Workout } from '../../shared/schemas';
import { formatDate } from '../lib/format';
import { WorkoutSummary } from './WorkoutSummary';
import { useI18n } from '../i18n/LanguageContext';

const minutesBetween = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 60000);

interface DayLogProps {
  day: Date;
  workouts: Workout[];
  onDelete: (id: string) => void;
}

/** The workouts done on the selected day. */
export function DayLog({ day, workouts, onDelete }: DayLogProps) {
  const { t } = useI18n();
  return (
    <section className="space-y-2">
      <h3 className="text-sm text-muted first-letter:uppercase">{formatDate(day)}</h3>
      {workouts.length === 0 && <p className="rounded-2xl bg-surface p-4 text-sm text-muted">{t.calendar.noWorkout}</p>}
      {workouts.map(workout => (
        <article key={workout.id} className="space-y-3 rounded-2xl bg-surface p-4">
          <header className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h4 className="font-semibold">{workout.programName}</h4>
              <p className="text-sm text-muted">{t.calendar.minutes(minutesBetween(workout.startedAt, workout.finishedAt))}</p>
            </div>
            <button type="button" aria-label={t.calendar.deleteWorkout} onClick={() => onDelete(workout.id)} className="-m-2 grid size-11 place-items-center text-muted">
              <Trash2 size={18} />
            </button>
          </header>
          <WorkoutSummary workout={workout} />
        </article>
      ))}
    </section>
  );
}
