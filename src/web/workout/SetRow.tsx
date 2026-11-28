import { Check } from 'lucide-react';
import { LOAD_STEP, type Equipment } from '../../shared/catalog';
import { Field } from '../components/Field';
import { Stepper } from '../components/Stepper';
import { formatDuration, formatLoad } from '../lib/format';
import type { DraftSet } from './activeWorkout';

export type SetState = 'done' | 'next' | 'later';

interface SetRowProps {
  number: number;
  set: DraftSet;
  state: SetState;
  equipment: Equipment;
  restSeconds: number;
  onChange: (changes: Partial<Pick<DraftSet, 'weight' | 'reps'>>) => void;
  onComplete: () => void;
  onReopen: () => void;
}

/**
 * One set. Only the next set to do shows its controls: adjust the load and reps, then one
 * tap validates it and starts the rest. Done and later sets are a single line.
 */
export function SetRow({ number, set, state, equipment, restSeconds, onChange, onComplete, onReopen }: SetRowProps) {
  const summary = `${formatLoad(set.weight, equipment === 'bodyweight')} × ${set.reps}`;

  if (state === 'done') {
    return (
      <button type="button" onClick={onReopen} aria-label={`Série ${number} validée : ${summary}. Toucher pour la corriger.`} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left active:bg-raised">
        <span className="grid size-7 place-items-center rounded-full bg-accent text-accent-ink"><Check size={16} /></span>
        <span className="text-muted">Série {number}</span>
        <span className="ml-auto font-semibold tabular-nums">{summary}</span>
      </button>
    );
  }

  if (state === 'later') {
    return (
      <div className="flex min-h-12 items-center gap-3 px-3 text-muted">
        <span className="grid size-7 place-items-center rounded-full border border-line text-sm tabular-nums">{number}</span>
        <span>Série {number}</span>
        <span className="ml-auto tabular-nums">{summary}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label={`Série ${number} · charge (kg)`}>
          <Stepper label="Charge en kilos" value={set.weight} step={LOAD_STEP[equipment] || 1} max={500} onChange={weight => onChange({ weight })} />
        </Field>
        <Field label="Répétitions">
          <Stepper label="Répétitions" value={set.reps} step={1} max={100} integer onChange={reps => onChange({ reps })} />
        </Field>
      </div>
      <button type="button" onClick={onComplete} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent text-lg font-semibold text-accent-ink active:brightness-90">
        <Check size={20} />
        {restSeconds > 0 ? `Valider + repos ${formatDuration(restSeconds)}` : 'Valider'}
      </button>
    </div>
  );
}
