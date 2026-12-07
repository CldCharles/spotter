import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Workout } from '../../shared/schemas';
import { localDateKey } from '../../shared/stats';
import { DayLog } from './DayLog';
import { initialDay, monthGrid } from './month';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

interface TrainingCalendarProps {
  workouts: Workout[];
  onDelete: (id: string) => void;
}

/** Month view: training days are highlighted; touching a day shows what was done. */
export function TrainingCalendar({ workouts, onDelete }: TrainingCalendarProps) {
  const today = new Date();
  // Opens on the most recent workout when this month is empty (e.g. right after a Strong import).
  const [opening] = useState(() => initialDay(workouts.map(workout => workout.finishedAt), today));
  const [month, setMonth] = useState(() => new Date(opening.getFullYear(), opening.getMonth(), 1));
  const [selected, setSelected] = useState(() => localDateKey(opening));

  const byDay = useMemo(() => {
    const map = new Map<string, Workout[]>();
    for (const workout of workouts) {
      const key = localDateKey(workout.finishedAt);
      map.set(key, [...(map.get(key) ?? []), workout]);
    }
    return map;
  }, [workouts]);

  const weeks = monthGrid(month.getFullYear(), month.getMonth());
  const monthCount = weeks.flat().filter(day => day && byDay.has(localDateKey(day))).length;
  const shiftMonth = (offset: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1));
  const [year, monthIndex, dayOfMonth] = selected.split('-').map(Number) as [number, number, number];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-surface p-3" aria-label="Calendrier des séances">
        <header className="flex items-center">
          <button type="button" aria-label="Mois précédent" onClick={() => shiftMonth(-1)} className="grid size-11 place-items-center text-muted"><ChevronLeft size={20} /></button>
          <div className="flex-1 text-center">
            <h2 className="font-semibold first-letter:uppercase">{monthFormat.format(month)}</h2>
            <p className="text-xs text-muted">{monthCount} jour{monthCount > 1 ? 's' : ''} d’entraînement</p>
          </div>
          <button type="button" aria-label="Mois suivant" onClick={() => shiftMonth(1)} className="grid size-11 place-items-center text-muted"><ChevronRight size={20} /></button>
        </header>
        <div className="mt-2 grid grid-cols-7 text-center text-xs text-muted" aria-hidden>
          {WEEKDAYS.map((day, index) => <span key={index} className="py-1">{day}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {weeks.flat().map((day, index) => {
            if (!day) return <span key={index} />;
            const key = localDateKey(day);
            const trained = byDay.has(key);
            const isToday = key === localDateKey(today);
            const isSelected = key === selected;
            return (
              <button
                key={index}
                type="button"
                onClick={() => setSelected(key)}
                aria-pressed={isSelected}
                aria-label={`${day.getDate()}${trained ? ', séance faite' : ''}`}
                className={[
                  'grid aspect-square place-items-center rounded-xl text-sm tabular-nums',
                  trained ? 'bg-accent-soft font-semibold text-accent' : 'text-text',
                  isSelected ? 'ring-2 ring-accent' : isToday ? 'ring-1 ring-muted' : '',
                ].join(' ')}
              >
                {day.getDate()}
              </button>
            );
          })}
        </div>
      </section>
      <DayLog day={new Date(year, monthIndex - 1, dayOfMonth)} workouts={byDay.get(selected) ?? []} onDelete={onDelete} />
    </div>
  );
}
