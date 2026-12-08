import { Check } from 'lucide-react';
import { LOAD_STEP, type Equipment } from '../../shared/catalog';
import { Field } from '../components/Field';
import { Stepper } from '../components/Stepper';
import { formatDuration, formatLoad } from '../lib/format';
import { canComplete, type DraftSet } from './activeWorkout';
import { useI18n } from '../i18n/LanguageContext';

interface SetRowProps {
  number: number;
  set: DraftSet;
  /** The open set shows its controls; the others are one line, touched to open them. */
  open: boolean;
  equipment: Equipment;
  restSeconds: number;
  onOpen: () => void;
  onChange: (changes: Partial<Pick<DraftSet, 'weight' | 'reps'>>) => void;
  onComplete: () => void;
  onReopen: () => void;
  onClose: () => void;
}

/**
 * One set. Any set can be opened: to do them in another order, or to correct one already
 * validated. A new set is validated in one tap, which starts the rest.
 */
export function SetRow({ number, set, open, equipment, restSeconds, onOpen, onChange, onComplete, onReopen, onClose }: SetRowProps) {
  const { t } = useI18n();
  const bodyweight = equipment === 'bodyweight';
  const summary = set.weight === null ? `— × ${set.reps}` : `${formatLoad(set.weight, bodyweight)} × ${set.reps}`;

  if (!open) {
    return (
      <button type="button" onClick={onOpen} aria-label={t.set.label(number, set.done, summary)} className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left active:bg-raised ${set.done ? '' : 'text-muted'}`}>
        {set.done
          ? <span className="grid size-7 place-items-center rounded-full bg-accent text-accent-ink"><Check size={16} /></span>
          : <span className="grid size-7 place-items-center rounded-full border border-line text-sm tabular-nums">{number}</span>}
        <span className={set.done ? 'text-muted' : ''}>{t.set.title(number)}</span>
        <span className={`ml-auto tabular-nums ${set.done ? 'font-semibold' : ''}`}>{summary}</span>
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label={t.set.load(number)}>
          <Stepper label={t.set.loadLong} value={set.weight} step={LOAD_STEP[equipment] || 1} max={500} onChange={weight => onChange({ weight })} />
        </Field>
        <Field label={t.set.reps}>
          <Stepper label={t.set.reps} value={set.reps} step={1} max={100} integer onChange={reps => onChange({ reps })} />
        </Field>
      </div>
      {set.done ? (
        // Already validated: changes apply as they are typed, nothing to confirm.
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onReopen} className="min-h-12 rounded-xl text-sm text-muted active:bg-raised">{t.set.undo}</button>
          <button type="button" onClick={onClose} className="min-h-12 rounded-xl bg-raised font-semibold active:bg-line">OK</button>
        </div>
      ) : (
        <button type="button" onClick={onComplete} disabled={!canComplete(set)} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent text-lg font-semibold text-accent-ink active:brightness-90 disabled:opacity-40">
          <Check size={20} />
          {set.weight === null ? t.set.needLoad : set.reps <= 0 ? t.set.needReps : restSeconds > 0 ? t.set.completeAndRest(formatDuration(restSeconds)) : t.set.complete}
        </button>
      )}
    </div>
  );
}
