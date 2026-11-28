import type { WeekCount } from '../../shared/stats';

const dayMonth = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'numeric' });

/** Workouts per week as bars; the current week is the last one. */
export function WeeklyBars({ weeks }: { weeks: WeekCount[] }) {
  const highest = Math.max(1, ...weeks.map(w => w.count));
  return (
    <ol className="flex h-36 items-end gap-2" aria-label="Séances par semaine">
      {weeks.map((week, index) => {
        const [y, m, d] = week.weekStart.split('-').map(Number) as [number, number, number];
        const current = index === weeks.length - 1;
        return (
          <li key={week.weekStart} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-xs tabular-nums">{week.count}</span>
            <span
              className={`w-full rounded-md ${current ? 'bg-accent' : 'bg-raised'}`}
              style={{ height: `${(week.count / highest) * 100}%`, minHeight: 4 }}
              aria-label={`Semaine du ${dayMonth.format(new Date(y, m - 1, d))} : ${week.count} séance${week.count > 1 ? 's' : ''}`}
            />
            <span className="text-[10px] tabular-nums text-muted">{dayMonth.format(new Date(y, m - 1, d))}</span>
          </li>
        );
      })}
    </ol>
  );
}
