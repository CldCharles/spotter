import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useExercises } from '../exercises/ExercisesContext';
import type { PlannedExercise } from '../../shared/schemas';
import { Field } from '../components/Field';
import { MachineImage } from '../components/MachineImage';
import { Stepper } from '../components/Stepper';
import { ReplaceButton } from '../workout/ExerciseCard';
import { useI18n } from '../i18n/LanguageContext';

interface PlannedExerciseEditorProps {
  plan: PlannedExercise;
  position: number;
  isFirst: boolean;
  isLast: boolean;
  onChange: (changes: Partial<PlannedExercise>) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
  onReplace: () => void;
}

/** One exercise of a program: sets, rep range and rest, with order controls. */
export function PlannedExerciseEditor({ plan, position, isFirst, isLast, onChange, onMove, onRemove, onReplace }: PlannedExerciseEditorProps) {
  const { find, note } = useExercises();
  const { t } = useI18n();
  const exercise = find(plan.exerciseId);
  const where = note(plan.exerciseId);

  return (
    <section className="space-y-3 rounded-2xl bg-surface p-4">
      <header className="flex items-start gap-2">
        <span className="mt-0.5 text-sm tabular-nums text-muted">{position}.</span>
        <MachineImage exerciseId={plan.exerciseId} size="size-12" />
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{exercise?.name ?? plan.exerciseId}</h3>
          {where && <p className="text-sm text-muted">{where}</p>}
        </div>
        <div className="-my-2 flex">
          <button type="button" aria-label={t.programs.moveUp} disabled={isFirst} onClick={() => onMove(-1)} className="grid size-11 place-items-center text-muted disabled:opacity-30"><ArrowUp size={18} /></button>
          <button type="button" aria-label={t.programs.moveDown} disabled={isLast} onClick={() => onMove(1)} className="grid size-11 place-items-center text-muted disabled:opacity-30"><ArrowDown size={18} /></button>
          <button type="button" aria-label={t.programs.remove} onClick={onRemove} className="grid size-11 place-items-center text-danger"><Trash2 size={18} /></button>
        </div>
      </header>
      <ReplaceButton onClick={onReplace} className="-my-2" />
      <div className="grid grid-cols-2 gap-2">
        <Field label={t.plan.sets}><Stepper label={t.plan.sets} value={plan.sets} step={1} min={1} integer max={10} onChange={sets => onChange({ sets })} /></Field>
        <Field label={t.plan.rest}><Stepper label={t.plan.restLong} value={plan.restSeconds} step={15} max={600} integer onChange={restSeconds => onChange({ restSeconds })} /></Field>
        <Field label={t.plan.repsMin}><Stepper label={t.plan.repsMinLong} value={plan.repsMin} step={1} min={1} integer max={50} onChange={repsMin => onChange({ repsMin, repsMax: Math.max(repsMin, plan.repsMax) })} /></Field>
        <Field label={t.plan.repsMax}><Stepper label={t.plan.repsMaxLong} value={plan.repsMax} step={1} min={1} integer max={50} onChange={repsMax => onChange({ repsMax, repsMin: Math.min(repsMax, plan.repsMin) })} /></Field>
      </div>
    </section>
  );
}

