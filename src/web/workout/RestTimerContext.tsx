import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readJson, writeJson } from '../lib/storage';

// Rest between sets. The timer stores its end time rather than counting down, so it stays
// right when the phone locks the screen or the app is reloaded.

const KEY = 'spotter.rest-ends-at';

interface RestTimerValue {
  /** Seconds left, or null when no rest is running. */
  remaining: number | null;
  start: (seconds: number) => void;
  extend: (seconds: number) => void;
  stop: () => void;
}

const RestTimerContext = createContext<RestTimerValue | null>(null);

export function RestTimerProvider({ children }: { children: ReactNode }) {
  const [endsAt, setEndsAt] = useState<number | null>(() => readJson<number | null>(KEY, null));
  const [now, setNow] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => writeJson(KEY, endsAt), [endsAt]);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= endsAt) {
        signalEnd(audio.current);
        setEndsAt(null);
      }
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [endsAt]);

  const value = useMemo<RestTimerValue>(() => ({
    remaining: endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000)),
    start: seconds => {
      // Browsers only allow sound after a tap: create the audio context now, during the tap.
      audio.current ??= new AudioContext();
      void audio.current.resume();
      setNow(Date.now());
      setEndsAt(seconds > 0 ? Date.now() + seconds * 1000 : null);
    },
    extend: seconds => setEndsAt(current => (current === null ? null : current + seconds * 1000)),
    stop: () => setEndsAt(null),
  }), [endsAt, now]);

  return <RestTimerContext value={value}>{children}</RestTimerContext>;
}

export function useRestTimer() {
  const context = use(RestTimerContext);
  if (!context) throw new Error('useRestTimer doit être utilisé dans <RestTimerProvider>.');
  return context;
}

/** Vibrates (Android) and plays two short beeps. iPhones do not support vibration on the web. */
function signalEnd(audio: AudioContext | null) {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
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
}
