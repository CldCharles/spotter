import { formatDuration } from '../lib/format';
import { useRestRemaining, useRestTimer } from './RestTimerContext';

/** Sticks above the tab bar while a rest is running. */
export function RestTimerBar() {
  const remaining = useRestRemaining();
  const { extend, stop } = useRestTimer();
  if (remaining === null) return null;

  return (
    <div role="timer" aria-live="off" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] px-4 pb-2">
      <div className="mx-auto flex max-w-lg items-center gap-2 rounded-2xl bg-accent p-2 pl-4 text-accent-ink shadow-lg">
        <span className="text-sm font-medium">Repos</span>
        <span className="flex-1 text-3xl font-bold tabular-nums">{formatDuration(remaining)}</span>
        <button type="button" onClick={() => extend(15)} className="min-h-12 rounded-xl px-3 font-semibold active:bg-black/10">+15 s</button>
        <button type="button" onClick={stop} className="min-h-12 rounded-xl bg-accent-ink px-4 font-semibold text-accent">Passer</button>
      </div>
    </div>
  );
}
