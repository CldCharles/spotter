import { MachineImage } from '../components/MachineImage';
import { equipmentLabel } from '../lib/format';
import { useI18n } from '../i18n/LanguageContext';
import { useExercises, type ExerciseInfo } from './ExercisesContext';

/** An exercise to choose in a list: photo of the machine, name, and where to find it. */
export function ExerciseRow({ exercise, onPick }: { exercise: ExerciseInfo; onPick: (exercise: ExerciseInfo) => void }) {
  const { note } = useExercises();
  const { t } = useI18n();
  return (
    <button type="button" onClick={() => onPick(exercise)} className="flex min-h-16 w-full items-center gap-3 border-b border-line py-2 text-left active:bg-surface">
      <MachineImage exerciseId={exercise.id} size="size-14" />
      <span className="min-w-0">
        <span className="block">{exercise.name}</span>
        <span className="text-sm text-muted">
          {exercise.custom ? t.exercises.mine(equipmentLabel(exercise.equipment)) : note(exercise.id) ?? equipmentLabel(exercise.equipment)}
        </span>
      </span>
    </button>
  );
}
