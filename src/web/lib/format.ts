import type { Equipment, Muscle } from '../../shared/catalog';
import type { PerformedSet } from '../../shared/schemas';

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Pectoraux',
  back: 'Dos',
  legs: 'Jambes',
  shoulders: 'Épaules',
  arms: 'Bras',
  core: 'Abdos',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  stack: 'Machine guidée',
  plate: 'Machine à disques',
  smith: 'Smith machine',
  cable: 'Poulie',
  barbell: 'Barre',
  dumbbell: 'Haltères',
  bodyweight: 'Poids du corps',
  other: 'Autre',
};

const dateFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

/** 62.5 → "62,5 kg". */
export const formatWeight = (kg: number) => `${kg.toLocaleString('fr-FR')} kg`;

/** 90 → "1:30". */
export function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** Load of a set: "62,5 kg", or "PDC" (poids du corps) for bodyweight work without extra load. */
export const formatLoad = (kg: number, bodyweight: boolean) => (bodyweight && kg === 0 ? 'PDC' : formatWeight(kg));

/** [60×8, 60×8, 60×7] → "60 kg · 8, 8, 7". Sets at different loads are listed one by one. */
export function formatSets(sets: PerformedSet[], bodyweight = false) {
  if (sets.length === 0) return '—';
  const weights = new Set(sets.map(set => set.weight));
  if (weights.size === 1) return `${formatLoad(sets[0]!.weight, bodyweight)} · ${sets.map(set => set.reps).join(', ')}`;
  return sets.map(set => `${formatLoad(set.weight, bodyweight)} × ${set.reps}`).join(', ');
}

/** 1 → "1 exercice", 6 → "6 exercices". */
export const countExercises = (count: number) => `${count} exercice${count > 1 ? 's' : ''}`;
