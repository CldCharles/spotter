import { MachineImage } from '../components/MachineImage';
import { EQUIPMENT_LABELS } from '../lib/format';
import { useExercises, type ExerciseInfo } from './ExercisesContext';

/** An exercise to choose in a list: photo of the machine, name, and where to find it. */
export function ExerciseRow({ exercise, onPick }: { exercise: ExerciseInfo; onPick: (exercise: ExerciseInfo) => void }) {
  const { note } = useExercises();
  return (
    <button type="button" onClick={() => onPick(exercise)} className="flex min-h-16 w-full items-center gap-3 border-b border-line py-2 text-left active:bg-surface">
      <MachineImage exerciseId={exercise.id} size="size-14" />
      <span className="min-w-0">
        <span className="block">{exercise.name}</span>
        <span className="text-sm text-muted">
          {exercise.custom ? `Mon exercice · ${EQUIPMENT_LABELS[exercise.equipment]}` : note(exercise.id) ?? EQUIPMENT_LABELS[exercise.equipment]}
        </span>
      </span>
    </button>
  );
}
