import { DEFAULT_LANGUAGE, initialLanguage, LOCALES, type Language } from './languages';
import { MESSAGES, type Messages } from './messages';

// The language in use, for code outside React components (API errors, form checks, dates).
// Components read it through useI18n() (LanguageContext.tsx), which re-renders them when it
// changes. The choice is kept on the phone, for every account and before signing in.

const KEY = 'spotter.language';

let current: Language = DEFAULT_LANGUAGE;

/** The saved choice, else the browser's language, else French. */
export function loadLanguage(): Language {
  let saved: string | null = null;
  try { saved = localStorage.getItem(KEY); } catch { /* Storage unavailable: use the browser's. */ }
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
  return initialLanguage(saved, preferred);
}

/** Uses a language everywhere, including `<html lang>` (screen readers, fonts, hyphenation). */
export function applyLanguage(language: Language) {
  current = language;
  if (typeof document !== 'undefined') document.documentElement.lang = language; // not in tests
}

export function saveLanguage(language: Language) {
  try { localStorage.setItem(KEY, language); } catch { /* Not kept: the browser's language next time. */ }
}

export const currentLanguage = () => current;
export const messages = (): Messages => MESSAGES[current];
export const locale = () => LOCALES[current];
