// Languages of the app. French is the source of every text and the fallback: a phone set to a
// language Spotter does not speak opens in French.

export const LANGUAGES = ['fr', 'en', 'ko', 'th'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'fr';

/** Locale used by Intl for dates and numbers. */
export const LOCALES: Record<Language, string> = {
  fr: 'fr-FR',
  en: 'en-US',
  ko: 'ko-KR',
  th: 'th-TH',
};

/** Each language written in itself, for the language picker. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  fr: 'Français',
  en: 'English',
  ko: '한국어',
  th: 'ไทย',
};

export const isLanguage = (value: unknown): value is Language => LANGUAGES.includes(value as Language);

/**
 * The first language of the browser that Spotter speaks ("ko-KR" → "ko"), else French.
 * `preferred` is `navigator.languages`, most wanted first.
 */
export function detectLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const primary = tag.toLowerCase().split('-')[0];
    if (isLanguage(primary)) return primary;
  }
  return DEFAULT_LANGUAGE;
}

/** The language chosen in Mon compte if there is one, else the browser's. */
export function initialLanguage(saved: string | null, preferred: readonly string[]): Language {
  return isLanguage(saved) ? saved : detectLanguage(preferred);
}
