import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '../components/Button';
import { ExercisePicker } from '../programs/ExercisePicker';
import { findAlternatives } from './alternatives';
import { ExerciseRow } from './ExerciseRow';
import { useExercises, type ExerciseInfo } from './ExercisesContext';
import { useI18n } from '../i18n/LanguageContext';

interface AlternativesSheetProps {
  exerciseId: string;
  /** Exercises already in the workout or program: not proposed. */
  excluded: readonly string[];
  onPick: (exercise: ExerciseInfo) => void;
  onClose: () => void;
}

/** Panel at the bottom of the screen with one or two recommended replacements, and the full list. */
export function AlternativesSheet({ exerciseId, excluded, onPick, onClose }: AlternativesSheetProps) {
  const { choices, find } = useExercises();
  const { t } = useI18n();
  const [browsing, setBrowsing] = useState(false);
  const current = find(exerciseId);
  const recommended = useMemo(() => (current ? findAlternatives(current, choices, excluded) : []), [current, choices, excluded]);

  // Nothing fits: the whole list, with search and creation.
  if (browsing) return <ExercisePicker onPick={onPick} onClose={() => setBrowsing(false)} />;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t.exercises.alternative} className="fixed inset-0 z-10 flex items-end bg-black/40" onClick={onClose}>
      <div className="mx-auto w-full max-w-lg rounded-t-3xl bg-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={event => event.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">{t.exercises.alternative}</h2>
            <p className="truncate text-sm text-muted">{t.exercises.insteadOf(current?.name ?? exerciseId)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t.common.close} className="-mr-2 -mt-2 grid size-12 place-items-center text-muted"><X size={24} /></button>
        </div>
        {recommended.length > 0
          ? <ul className="mt-2">{recommended.map(exercise => <li key={exercise.id}><ExerciseRow exercise={exercise} onPick={onPick} /></li>)}</ul>
          : <p className="py-6 text-center text-muted">{t.exercises.noAlternative}</p>}
        <Button className="mt-4 w-full" onClick={() => setBrowsing(true)}>{t.exercises.other}</Button>
      </div>
    </div>,
    document.body,
  );
}
