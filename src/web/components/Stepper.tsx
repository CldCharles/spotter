import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  label: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}

/** A number with large − and + buttons, usable with one thumb. The number can also be typed. */
export function Stepper({ label, value, step, min = 0, max = 999, onChange }: StepperProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next * 100) / 100));
  // While typing, keep the raw text ("62," is not a number yet) and apply it when leaving the field.
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    const typed = Number(draft?.replace(',', '.'));
    if (draft !== null && draft.trim() !== '' && Number.isFinite(typed)) onChange(clamp(typed));
    setDraft(null);
  }

  return (
    <div className="flex items-center rounded-xl bg-raised">
      <button type="button" aria-label={`${label} : moins ${step}`} className="grid size-12 shrink-0 place-items-center text-muted active:text-text" onClick={() => onChange(clamp(value - step))}>
        <Minus size={20} />
      </button>
      <label className="min-w-0 flex-1">
        <span className="sr-only">{label}</span>
        <input
          type="text"
          inputMode="decimal"
          value={draft ?? String(value).replace('.', ',')}
          onFocus={event => event.target.select()}
          onChange={event => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
          className="w-full bg-transparent text-center text-xl font-semibold tabular-nums outline-none"
        />
      </label>
      <button type="button" aria-label={`${label} : plus ${step}`} className="grid size-12 shrink-0 place-items-center text-muted active:text-text" onClick={() => onChange(clamp(value + step))}>
        <Plus size={20} />
      </button>
    </div>
  );
}
