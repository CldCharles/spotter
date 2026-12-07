// Month grid for the calendar: weeks start on Monday, days outside the month are null.

export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const cells: (Date | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/**
 * The day the calendar opens on: today, unless nothing was done this month while older workouts
 * exist (an imported history, a long break). Then the day of the most recent workout, so the
 * history is visible without paging back month by month.
 */
export function initialDay(finishedAts: string[], today: Date): Date {
  const latest = finishedAts.reduce<string | null>((max, value) => (max === null || Date.parse(value) > Date.parse(max) ? value : max), null);
  if (latest === null) return today;
  const day = new Date(latest);
  if (day > today) return today;
  const sameMonth = (date: Date) => date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
  return sameMonth(day) ? today : day;
}
