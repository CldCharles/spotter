import type { ReactNode } from 'react';

/** A small caption above a control. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-sm text-muted" aria-hidden>{label}</p>
      {children}
    </div>
  );
}
