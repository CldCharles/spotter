import { describe, expect, it } from 'vitest';
import { initialDay } from '../src/web/calendar/month';
import { localDateKey } from '../src/shared/stats';

describe('calendar opening day', () => {
  const today = new Date(2026, 11, 7, 12);

  it('opens on today without workouts, or when this month has one', () => {
    expect(initialDay([], today)).toBe(today);
    expect(initialDay([new Date(2026, 11, 2, 18).toISOString(), new Date(2025, 5, 1, 18).toISOString()], today)).toBe(today);
  });

  it('opens on the most recent workout when this month is empty (imported history)', () => {
    const history = [new Date(2024, 2, 4, 19).toISOString(), new Date(2025, 7, 21, 19).toISOString(), new Date(2023, 0, 9, 19).toISOString()];
    expect(localDateKey(initialDay(history, today))).toBe('2025-08-21');
  });

  it('ignores a workout dated in the future', () => {
    expect(initialDay([new Date(2027, 0, 3, 10).toISOString()], today)).toBe(today);
  });
});
