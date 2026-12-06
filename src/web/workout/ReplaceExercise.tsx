import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../components/Button';
import { AlternativesSheet } from '../exercises/AlternativesSheet';
import type { ExerciseInfo } from '../exercises/ExercisesContext';
import { describeError } from '../lib/api';
import { replaceInProgram } from '../programs/replaceInProgram';
import { useWorkout } from './WorkoutContext';

interface ReplaceExerciseProps {
  /** Position of the exercise in the workout. */
  index: number;
  onClose: () => void;
}

/** Choose an alternative to an exercise of the workout, then replace it for today or in the program too. */
export function ReplaceExercise({ index, onClose }: ReplaceExerciseProps) {
  const { workout, replaceExercise } = useWorkout();
  const [chosen, setChosen] = useState<ExerciseInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const excluded = useMemo(() => workout?.exercises.map(exercise => exercise.plan.exerciseId) ?? [], [workout]);
  const fromId = workout?.exercises[index]?.plan.exerciseId;

  if (!workout || !fromId) return null;
  if (!chosen) return <AlternativesSheet exerciseId={fromId} excluded={excluded} onPick={setChosen} onClose={onClose} />;

  async function replace(inProgram: boolean) {
    setSaving(true);
    await replaceExercise(index, chosen!.id);
    if (!inProgram) return onClose();
    try {
      if (await replaceInProgram(workout!.programId, index, fromId!, chosen!.id)) return onClose();
      setError('Remplacé pour cette séance. Le programme a changé entre-temps : modifie-le depuis Programmes.');
    } catch (failure) {
      setError(`Remplacé pour cette séance seulement. Programme non modifié : ${describeError(failure)}`);
    }
    setSaving(false);
  }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Remplacer l’exercice" className="fixed inset-0 z-10 flex items-end bg-black/40">
      <div className="mx-auto w-full max-w-lg space-y-3 rounded-t-3xl bg-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p className="text-center">Remplacer par <span className="font-semibold">{chosen.name}</span></p>
        {error ? (
          <>
            <p role="alert" className="text-center text-sm text-danger">{error}</p>
            <Button className="w-full" onClick={onClose}>OK</Button>
          </>
        ) : (
          <div className="grid gap-2">
            <Button variant="primary" disabled={saving} onClick={() => replace(false)}>Pour cette séance</Button>
            <Button disabled={saving} onClick={() => replace(true)}>Aussi dans le programme</Button>
            <Button variant="ghost" disabled={saving} onClick={() => setChosen(null)}>Retour</Button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
