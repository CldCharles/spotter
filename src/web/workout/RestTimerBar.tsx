import { formatDuration } from '../lib/format';
import { useRestRemaining, useRestTimer } from './RestTimerContext';
import { useI18n } from '../i18n/LanguageContext';

/** Sticks above the tab bar while a rest is running. */
export function RestTimerBar() {
  const remaining = useRestRemaining();
  const { extend, stop } = useRestTimer();
  const { t } = useI18n();
  if (remaining === null) return null;

  return (
    <div role="timer" aria-live="off" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] px-4 pb-2">
      <div className="mx-auto flex max-w-lg items-center gap-2 rounded-2xl bg-accent p-2 pl-4 text-accent-ink shadow-lg">
        <span className="text-sm font-medium">{t.rest.title}</span>
        <span className="flex-1 text-3xl font-bold tabular-nums">{formatDuration(remaining)}</span>
        <button type="button" onClick={() => extend(15)} className="min-h-12 rounded-xl px-3 font-semibold active:bg-white/15">{t.rest.extend}</button>
        <button type="button" onClick={stop} className="min-h-12 rounded-xl bg-accent-ink px-4 font-semibold text-accent">{t.rest.skip}</button>
      </div>
    </div>
  );
}
