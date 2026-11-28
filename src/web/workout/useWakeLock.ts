import { useEffect } from 'react';

/** Keeps the screen on while the component is shown (where the browser supports it). */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let active = true;

    const acquire = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      const sentinel = await navigator.wakeLock.request('screen').catch(() => null);
      // The screen was left while the request was pending: give the lock straight back.
      if (!active) void sentinel?.release();
      else lock = sentinel;
    };

    void acquire();
    // The lock is released when the app goes to the background: take it again on return.
    document.addEventListener('visibilitychange', acquire);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, []);
}
