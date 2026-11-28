import { setDemoApi } from '../lib/api';
import { setDemoStorage } from '../lib/storage';
import { demoApi } from './demoApi';

// Demo mode switch. The flag lives in sessionStorage: a reload keeps the demo, closing the tab
// ends it. Everything the guest did is then gone.

const FLAG = 'spotter.demo';

function apply(enabled: boolean) {
  setDemoApi(enabled ? demoApi : null);
  setDemoStorage(enabled);
}

export function isDemo(): boolean {
  try { return sessionStorage.getItem(FLAG) === '1'; } catch { return false; }
}

/** Call once at startup, before React renders: resumes a demo after a reload. */
export function restoreDemo() {
  apply(isDemo());
}

export function enterDemo() {
  try { sessionStorage.setItem(FLAG, '1'); } catch { /* demo for this visit only */ }
  apply(true);
}

export function leaveDemo() {
  try { sessionStorage.clear(); } catch { /* nothing stored */ }
  apply(false);
}
