import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readJson, writeJson } from '../lib/storage';

// Rest between sets. The timer stores its end time rather than counting down, so it stays
// right when the phone locks the screen or the app is reloaded.
//
// Two contexts: the actions never change, so the workout screen that only starts or stops
// the rest does not re-render while it runs. Only the timer bar follows the seconds.

const KEY = 'spotter.rest-ends-at';

interface RestTimerActions {
  start: (seconds: number) => void;
  extend: (seconds: number) => void;
  stop: () => void;
}

const ActionsContext = createContext<RestTimerActions | null>(null);
const EndsAtContext = createContext<number | null>(null);

export function RestTimerProvider({ children }: { children: ReactNode }) {
  // A rest that ended while the app was closed is simply over: no late alert.
  const [endsAt, setEndsAt] = useState<number | null>(() => {
    const saved = readJson<number | null>(KEY, null);
    return saved !== null && saved > Date.now() ? saved : null;
  });
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => writeJson(KEY, endsAt), [endsAt]);

  useEffect(() => {
    if (endsAt === null) return;
    const timeout = setTimeout(() => {
      signalEnd(audio.current);
      setEndsAt(null);
    }, endsAt - Date.now());
    return () => clearTimeout(timeout);
  }, [endsAt]);

  const actions = useMemo<RestTimerActions>(() => ({
    start: seconds => {
      prepareSound(audio);
      setEndsAt(seconds > 0 ? Date.now() + seconds * 1000 : null);
    },
    extend: seconds => setEndsAt(current => (current === null ? null : current + seconds * 1000)),
    stop: () => setEndsAt(null),
  }), []);

  return (
    <ActionsContext value={actions}>
      <EndsAtContext value={endsAt}>{children}</EndsAtContext>
    </ActionsContext>
  );
}

export function useRestTimer() {
  const actions = use(ActionsContext);
  if (!actions) throw new Error('useRestTimer doit être utilisé dans <RestTimerProvider>.');
  return actions;
}

/** Seconds left in the current rest, updated four times a second; null when there is none. */
export function useRestRemaining() {
  const endsAt = use(EndsAtContext);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [endsAt]);

  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** Browsers only allow sound after a tap: set it up during the tap that starts the rest. */
function prepareSound(audio: { current: AudioContext | null }) {
  // Safari 17+: "ambient" mixes the beep with the music already playing instead of pausing it
  // (the trade-off: like other ambient sounds, it follows the silent switch).
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';
  const context = (audio.current ??= new AudioContext());
  // Started during the tap (iPhones require it once), then paused between beeps so the app
  // does not hold the phone's audio.
  void context.resume().then(() => context.suspend());
}

/** Vibrates (Android) and plays two short beeps. */
function signalEnd(audio: AudioContext | null) {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  void audio.resume().then(() => {
    [0, 0.25].forEach(delay => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, audio.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + delay + 0.18);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(audio.currentTime + delay);
      oscillator.stop(audio.currentTime + delay + 0.2);
    });
    // Hand the audio back once the two beeps are over.
    setTimeout(() => void audio.suspend(), 600);
  });
}
