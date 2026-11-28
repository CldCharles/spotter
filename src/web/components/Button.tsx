import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink font-semibold active:brightness-90',
  secondary: 'bg-raised text-text active:bg-line',
  ghost: 'text-muted active:text-text',
  danger: 'bg-raised text-danger active:bg-line',
};

/** Shared look for buttons and button-like links. Every target is at least 48 px tall. */
export function buttonClass(variant: Variant = 'secondary', extra = '') {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base transition disabled:opacity-40 ${VARIANTS[variant]} ${extra}`;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant, className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
