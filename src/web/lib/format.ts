import type { Equipment, Muscle } from '../../shared/catalog';
import type { PerformedSet } from '../../shared/schemas';
import { locale, messages } from '../i18n/i18n';

// Dates, numbers and labels in the language in use (src/web/i18n): "62,5 kg" in French,
// "62.5 kg" in English. Intl formatters are costly to create: one per locale and format.

const formatters = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale()}|date|${JSON.stringify(options)}`;
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat(locale(), options));
  return formatters.get(key) as Intl.DateTimeFormat;
}

function numberFormat(maximumFractionDigits: number): Intl.NumberFormat {
  const key = `${locale()}|number|${maximumFractionDigits}`;
  if (!formatters.has(key)) formatters.set(key, new Intl.NumberFormat(locale(), { maximumFractionDigits }));
  return formatters.get(key) as Intl.NumberFormat;
}

export const muscleLabel = (muscle: Muscle) => messages().muscles[muscle];
export const equipmentLabel = (equipment: Equipment) => messages().equipment[equipment];

/** "mardi 8 décembre", "Tuesday, December 8", "12월 8일 화요일". */
export const formatDate = (date: string | Date) => dateFormat({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(date));
/** "8 déc.", "Dec 8". */
export const formatShortDate = (date: string | Date) => dateFormat({ day: 'numeric', month: 'short' }).format(new Date(date));
/** "8 décembre 2026". */
export const formatLongDate = (date: string | Date) => dateFormat({ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(date));
/** "08/12/2026", "12/8/2026". */
export const formatNumericDate = (date: string | Date) => dateFormat({ day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(date));
/** "8/12", "12/8": axis labels. */
export const formatDayMonth = (date: string | Date) => dateFormat({ day: 'numeric', month: 'numeric' }).format(new Date(date));
/** "décembre 2026", "December 2026", "2026년 12월". */
export const formatMonth = (date: Date) => dateFormat({ month: 'long', year: 'numeric' }).format(date);

/** Short names of the days, Monday first, for the calendar header ("L", "M"… in French). */
export function weekdayNames(): string[] {
  const format = dateFormat({ weekday: 'narrow' });
  // 2024-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, day) => format.format(new Date(2024, 0, 1 + day)));
}

/** 62.5 → "62,5" in French, "62.5" in English. */
export const formatNumber = (value: number, maximumFractionDigits = 2) => numberFormat(maximumFractionDigits).format(value);

/** Sorts names the way the language expects (accents, Hangul, Thai). */
export const compareText = (a: string, b: string) => a.localeCompare(b, locale());

/** 62.5 → "62,5 kg". */
export const formatWeight = (kg: number) => `${formatNumber(kg)} kg`;

/** 90 → "1:30". */
export function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** Load of a set: "62,5 kg", or "PDC" (bodyweight) for bodyweight work without extra load. */
export const formatLoad = (kg: number, bodyweight: boolean) => (bodyweight && kg === 0 ? messages().format.bodyweight : formatWeight(kg));

/** [60×8, 60×8, 60×7] → "60 kg · 8, 8, 7". Sets at different loads are listed one by one. */
export function formatSets(sets: PerformedSet[], bodyweight = false) {
  if (sets.length === 0) return '—';
  const weights = new Set(sets.map(set => set.weight));
  if (weights.size === 1) return `${formatLoad(sets[0]!.weight, bodyweight)} · ${sets.map(set => set.reps).join(', ')}`;
  return sets.map(set => `${formatLoad(set.weight, bodyweight)} × ${set.reps}`).join(', ');
}

/** 1 → "1 exercice", 6 → "6 exercices". */
export const countExercises = (count: number) => messages().format.exerciseCount(count);
