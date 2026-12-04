import { TrendingUp } from 'lucide-react';
import { useExercises } from '../exercises/ExercisesContext';
import type { SuggestionReason } from '../../shared/progression';
import { formatLoad, formatSets } from '../lib/format';
import type { ActiveExercise } from './activeWorkout';

const REASONS: Record<SuggestionReason, string> = {
  'increase-load': 'Fourchette atteinte sur toutes les séries : on monte la charge.',
  'add-rep': 'Même charge, une répétition de plus.',
  consolidate: 'Même charge, objectif le bas de la fourchette.',
};

/** What was done last time, and the target for today. */
export function LastTimeHint({ exercise }: { exercise: ActiveExercise }) {
  const { last, suggestion } = exercise;
  const { equipmentOf } = useExercises();
  const bodyweight = equipmentOf(exercise.plan.exerciseId) === 'bodyweight';
  if (!last) return <p className="text-sm text-muted">Première fois : choisis une charge confortable.</p>;

  return (
    <div className="space-y-1 rounded-xl bg-raised p-3 text-sm">
      <p className="text-muted">Dernière fois : <span className="text-text tabular-nums">{formatSets(last.sets, bodyweight)}</span></p>
      {suggestion && (
        <p className="flex items-start gap-2">
          <TrendingUp size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <span>
            Objectif <strong className="tabular-nums">{formatLoad(suggestion.weight, bodyweight)} × {suggestion.reps}</strong>
            <span className="block text-muted">{REASONS[suggestion.reason]}</span>
          </span>
        </p>
      )}
    </div>
  );
}
