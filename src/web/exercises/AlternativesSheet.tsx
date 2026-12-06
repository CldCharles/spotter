import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '../components/Button';
import { ExercisePicker } from '../programs/ExercisePicker';
import { findAlternatives } from './alternatives';
import { ExerciseRow } from './ExerciseRow';
import { useExercises, type ExerciseInfo } from './ExercisesContext';

interface AlternativesSheetProps {
  exerciseId: string;
  /** Exercises already in the workout or program: not proposed. */
  excluded: readonly string[];
  onPick: (exercise: ExerciseInfo) => void;
  onClose: () => void;
}

/** Full-screen list of the exercises that can replace one: same movement, then same muscle group. */
export function AlternativesSheet({ exerciseId, excluded, onPick, onClose }: AlternativesSheetProps) {
  const { choices, find } = useExercises();
  const [browsing, setBrowsing] = useState(false);
  const current = find(exerciseId);
  const { samePattern, sameMuscle } = useMemo(
    () => (current ? findAlternatives(current, choices, excluded) : { samePattern: [], sameMuscle: [] }),
    [current, choices, excluded],
  );

  // Nothing fits: the whole list, with search and creation.
  if (browsing) return <ExercisePicker onPick={onPick} onClose={() => setBrowsing(false)} />;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Exercice alternatif" className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex w-full max-w-lg items-start gap-2 p-4 pb-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">Exercice alternatif</h2>
          <p className="truncate text-sm text-muted">À la place de {current?.name ?? exerciseId}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Fermer" className="-mt-2 grid size-12 place-items-center text-muted"><X size={24} /></button>
      </div>
      <div className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-4 pb-[env(safe-area-inset-bottom)]">
        <Group title="Même mouvement" exercises={samePattern} onPick={onPick} />
        <Group title="Même groupe musculaire" exercises={sameMuscle} onPick={onPick} />
        {samePattern.length + sameMuscle.length === 0 && <p className="py-6 text-center text-muted">Aucune alternative dans ta salle.</p>}
        <div className="py-4">
          <Button className="w-full" onClick={() => setBrowsing(true)}>Autre exercice…</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Group({ title, exercises, onPick }: { title: string; exercises: ExerciseInfo[]; onPick: (exercise: ExerciseInfo) => void }) {
  if (exercises.length === 0) return null;
  return (
    <section className="pt-2">
      <h3 className="pb-1 text-sm font-medium text-muted">{title}</h3>
      <ul>
        {exercises.map(exercise => <li key={exercise.id}><ExerciseRow exercise={exercise} onPick={onPick} /></li>)}
      </ul>
    </section>
  );
}
