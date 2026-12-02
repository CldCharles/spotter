import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  label: string;
  /** Null shows an empty field (nothing entered yet). */
  value: number | null;
  step: number;
  min?: number;
  max?: number;
  /** Whole numbers only (reps, sets): numeric keypad, no decimals. */
  integer?: boolean;
  onChange: (value: number) => void;
}

/** A number with large − and + buttons, usable with one thumb. The number can also be typed. */
export function Stepper({ label, value, step, min = 0, max = 999, integer = false, onChange }: StepperProps) {
  const precision = integer ? 1 : 100;
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next * precision) / precision));
  // The raw text is kept while typing ("62," is not a number yet). Every valid value is applied
  // at once: on iPhone, tapping a button does not always leave the field first.
  const [draft, setDraft] = useState<string | null>(null);

  function type(text: string) {
    setDraft(text);
    const typed = Number(text.replace(',', '.'));
    if (text.trim() !== '' && Number.isFinite(typed)) onChange(clamp(typed));
  }

  return (
    <div className="flex items-center rounded-xl bg-raised">
      <button type="button" aria-label={`${label} : moins ${step}`} className="grid size-12 shrink-0 place-items-center text-muted active:text-text" onClick={() => onChange(clamp((value ?? step) - step))}>
        <Minus size={20} />
      </button>
      <label className="min-w-0 flex-1">
        <span className="sr-only">{label}</span>
        <input
          type="text"
          inputMode={integer ? 'numeric' : 'decimal'}
          value={draft ?? (value === null ? '' : String(value).replace('.', ','))}
          placeholder="—"
          onFocus={event => event.target.select()}
          onChange={event => type(event.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
          className="w-full bg-transparent text-center text-xl font-semibold tabular-nums outline-none placeholder:text-muted"
        />
      </label>
      <button type="button" aria-label={`${label} : plus ${step}`} className="grid size-12 shrink-0 place-items-center text-muted active:text-text" onClick={() => onChange(clamp((value ?? 0) + step))}>
        <Plus size={20} />
      </button>
    </div>
  );
}
