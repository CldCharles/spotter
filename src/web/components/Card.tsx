import type { ReactNode } from 'react';

/** A titled block of content. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** One key figure with its label. */
export function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface p-3 text-center">
      <p className="text-xl font-bold whitespace-nowrap tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
