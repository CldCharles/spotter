import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { applyLanguage, currentLanguage, saveLanguage } from './i18n';
import type { Language } from './languages';
import { MESSAGES, type Messages } from './messages';

// The language for the screens: `t` holds every text of the app in that language
// (`t.login.submit`, `t.signup.seatsLeft(3, 20)`). Changing it re-renders the app at once.

interface LanguageContextValue {
  language: Language;
  t: Messages;
  setLanguage: (language: Language) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setState] = useState(currentLanguage);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    t: MESSAGES[language],
    setLanguage: next => {
      applyLanguage(next);
      saveLanguage(next);
      setState(next);
    },
  }), [language]);

  return <LanguageContext value={value}>{children}</LanguageContext>;
}

/**
 * Runs `reset` when the language changes (not on the first render): a message kept as finished
 * text in a screen's state would otherwise stay in the previous language.
 */
export function useLanguageChange(reset: () => void) {
  const { language } = useI18n();
  const previous = useRef(language);
  useEffect(() => {
    if (previous.current === language) return;
    previous.current = language;
    reset();
  }, [language, reset]);
}

export function useI18n() {
  const context = use(LanguageContext);
  if (!context) throw new Error('useI18n must be used within <LanguageProvider>.');
  return context;
}
