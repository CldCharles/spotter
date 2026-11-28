import type { ReactNode } from 'react';

/** Loading, empty and error states share one discreet look. */
export function Message({ tone = 'muted', children }: { tone?: 'muted' | 'error'; children: ReactNode }) {
  const color = tone === 'error' ? 'text-danger' : 'text-muted';
  return <p role={tone === 'error' ? 'alert' : undefined} className={`rounded-xl bg-surface p-4 text-center ${color}`}>{children}</p>;
}
