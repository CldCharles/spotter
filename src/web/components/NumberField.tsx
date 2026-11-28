import type { InputHTMLAttributes } from 'react';

interface NumberFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'min' | 'max' | 'step'> {
  label: string;
}

/**
 * A labelled number input for forms: decimal keypad on phones, and both "75,8" and "75.8"
 * accepted (a type="number" field rejects the comma on some phones).
 */
export function NumberField({ label, ...input }: NumberFieldProps) {
  return (
    <label className="block space-y-1">
      <span className="text-sm text-muted">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        pattern="[0-9]+([.,][0-9]+)?"
        className="min-h-12 w-full rounded-xl bg-raised px-3 tabular-nums outline-none placeholder:text-muted"
        {...input}
      />
    </label>
  );
}
