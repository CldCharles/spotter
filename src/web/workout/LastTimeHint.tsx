import { TrendingUp } from 'lucide-react';
import { useExercises } from '../exercises/ExercisesContext';
import { formatLoad, formatSets } from '../lib/format';
import type { ActiveExercise } from './activeWorkout';
import { useI18n } from '../i18n/LanguageContext';

/** What was done last time, and the target for today. */
export function LastTimeHint({ exercise }: { exercise: ActiveExercise }) {
  const { last, suggestion } = exercise;
  const { equipmentOf } = useExercises();
  const { t } = useI18n();
  const bodyweight = equipmentOf(exercise.plan.exerciseId) === 'bodyweight';
  if (!last) return <p className="text-sm text-muted">{t.hint.firstTime}</p>;

  return (
    <div className="space-y-1 rounded-xl bg-raised p-3 text-sm">
      <p className="text-muted">{t.hint.lastTime} <span className="text-text tabular-nums">{formatSets(last.sets, bodyweight)}</span></p>
      {suggestion && (
        <p className="flex items-start gap-2">
          <TrendingUp size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <span>
            {t.hint.target} <strong className="tabular-nums">{formatLoad(suggestion.weight, bodyweight)} × {suggestion.reps}</strong>
            <span className="block text-muted">{t.hint.reasons[suggestion.reason]}</span>
          </span>
        </p>
      )}
    </div>
  );
}
