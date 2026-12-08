import { useState } from 'react';
import { ArrowLeftRight, Minus, Plus } from 'lucide-react';
import { useExercises } from '../exercises/ExercisesContext';
import { MachineImage } from '../components/MachineImage';
import { formatDuration, formatSets } from '../lib/format';
import { MAX_SETS, type ActiveExercise, type DraftSet } from './activeWorkout';
import { LastTimeHint } from './LastTimeHint';
import { SetRow } from './SetRow';
import { useI18n } from '../i18n/LanguageContext';

interface ExerciseCardProps {
  exercise: ActiveExercise;
  open: boolean;
  onOpen: () => void;
  onEditSet: (set: number, changes: Partial<Pick<DraftSet, 'weight' | 'reps'>>) => void;
  onCompleteSet: (set: number) => void;
  onReopenSet: (set: number) => void;
  onAddSet: () => void;
  onRemoveSet: () => void;
  /** Absent once a set is validated: the exercise can no longer be swapped. */
  onReplace?: () => void;
}

/** An exercise of the workout: a one-line summary when closed, every set when open. */
export function ExerciseCard({ exercise, open, onOpen, onEditSet, onCompleteSet, onReopenSet, onAddSet, onRemoveSet, onReplace }: ExerciseCardProps) {
  const { plan, sets } = exercise;
  const { find, note } = useExercises();
  const { t } = useI18n();
  const info = find(plan.exerciseId);
  const doneSets = sets.filter(set => set.done).map(set => ({ weight: set.weight ?? 0, reps: set.reps }));
  const finished = doneSets.length === sets.length;
  // The set chosen by touching it, otherwise the next one to do.
  const [chosenSet, setChosenSet] = useState<number | null>(null);
  const openSet = chosenSet !== null && chosenSet < sets.length ? chosenSet : sets.findIndex(set => !set.done);
  const target = `${plan.sets} × ${plan.repsMin === plan.repsMax ? plan.repsMin : `${plan.repsMin}–${plan.repsMax}`}`;

  if (!open) {
    return (
      <button type="button" onClick={onOpen} className={`flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface px-4 text-left ${finished ? 'opacity-60' : ''}`}>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{info?.name ?? plan.exerciseId}</span>
          <span className="block truncate text-sm text-muted">
            {doneSets.length > 0 ? formatSets(doneSets, info?.equipment === 'bodyweight') : t.workout.targetAndRest(target, formatDuration(plan.restSeconds))}
          </span>
        </span>
        <span className="text-sm tabular-nums text-muted">{doneSets.length}/{sets.length}</span>
      </button>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl bg-surface p-4 ring-1 ring-accent/40" aria-label={info?.name}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{info?.name ?? plan.exerciseId}</h2>
          <p className="text-sm text-muted">{[note(plan.exerciseId), t.workout.targetAndRest(target, formatDuration(plan.restSeconds))].filter(Boolean).join(' · ')}</p>
          {onReplace && <ReplaceButton onClick={onReplace} className="mt-1" />}
        </div>
        <MachineImage exerciseId={plan.exerciseId} size="size-20" />
      </header>
      <LastTimeHint exercise={exercise} />
      <ol className="space-y-1">
        {sets.map((set, index) => (
          <li key={index}>
            <SetRow
              number={index + 1}
              set={set}
              open={index === openSet}
              equipment={info?.equipment ?? 'stack'}
              restSeconds={plan.restSeconds}
              onOpen={() => setChosenSet(index)}
              onChange={changes => onEditSet(index, changes)}
              onComplete={() => { onCompleteSet(index); setChosenSet(null); }}
              onReopen={() => { onReopenSet(index); setChosenSet(index); }}
              onClose={() => setChosenSet(null)}
            />
          </li>
        ))}
      </ol>
      <div className="flex justify-center gap-2">
        <button type="button" onClick={onRemoveSet} className="flex min-h-12 items-center gap-1 px-3 text-sm text-muted disabled:opacity-30" disabled={sets.length <= 1 || sets.at(-1)?.done}>
          <Minus size={16} /> {t.workout.set}
        </button>
        <button type="button" onClick={onAddSet} disabled={sets.length >= MAX_SETS} className="flex min-h-12 items-center gap-1 px-3 text-sm text-muted disabled:opacity-30">
          <Plus size={16} /> {t.workout.set}
        </button>
      </div>
    </section>
  );
}

/** Opens the list of alternative exercises. */
export function ReplaceButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onClick} className={`-ml-1 flex min-h-11 items-center gap-1.5 whitespace-nowrap px-1 text-sm text-accent ${className}`}>
      <ArrowLeftRight size={16} className="shrink-0" /> {t.exercises.alternative}
    </button>
  );
}
