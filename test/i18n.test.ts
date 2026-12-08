import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG, SINCHON_NOTES } from '../src/shared/catalog';
import { applyLanguage, currentLanguage, messages } from '../src/web/i18n/i18n';
import { detectLanguage, initialLanguage, LANGUAGES } from '../src/web/i18n/languages';
import { MESSAGES } from '../src/web/i18n/messages';
import { countExercises, formatDate, formatMonth, formatWeight, weekdayNames } from '../src/web/lib/format';

afterEach(() => applyLanguage('fr'));

describe('choice of language', () => {
  it('takes the first browser language Spotter speaks', () => {
    expect(detectLanguage(['ko-KR', 'en-US'])).toBe('ko');
    expect(detectLanguage(['th'])).toBe('th');
    expect(detectLanguage(['en-GB'])).toBe('en');
    expect(detectLanguage(['de-DE', 'th-TH', 'en'])).toBe('th');
    expect(detectLanguage(['FR-ca'])).toBe('fr');
  });

  it('falls back to French for any other language, or none', () => {
    expect(detectLanguage(['de-DE', 'ja'])).toBe('fr');
    expect(detectLanguage([])).toBe('fr');
  });

  it('prefers the language chosen in Mon compte to the browser’s', () => {
    expect(initialLanguage('en', ['ko-KR'])).toBe('en');
    expect(initialLanguage('th', [])).toBe('th');
  });

  it('ignores a saved value that is not a language of the app', () => {
    expect(initialLanguage('es', ['ko-KR'])).toBe('ko');
    expect(initialLanguage(null, ['ja'])).toBe('fr');
    expect(initialLanguage('toString', ['en'])).toBe('en');
  });

  it('switches every text and format at once', () => {
    applyLanguage('ko');
    expect(currentLanguage()).toBe('ko');
    expect(messages().nav.home).toBe('홈');
    expect(countExercises(3)).toBe('운동 3개');
  });
});

/** Every text of a dictionary, as "path → kind", to compare its shape with French. */
function shape(value: unknown, path = ''): string[] {
  if (Array.isArray(value)) return [`${path} → array`];
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => shape(child, path ? `${path}.${key}` : key));
  }
  return [`${path} → ${typeof value}${typeof value === 'function' ? (value as (...args: never[]) => unknown).length : ''}`];
}

describe('dictionaries', () => {
  const genericIds = CATALOG.filter(exercise => !exercise.gym).map(exercise => exercise.id);
  const translated = (name: string) => name.trim().length > 0;

  for (const language of LANGUAGES.filter(language => language !== 'fr')) {
    const { exerciseNames, gymNotes, ...texts } = MESSAGES[language];
    const { exerciseNames: _names, gymNotes: _notes, ...french } = MESSAGES.fr;

    it(`${language}: has exactly the texts of French, with the same parameters`, () => {
      expect(shape(texts)).toEqual(shape(french));
    });

    it(`${language}: names every generic exercise and every gym note`, () => {
      expect(genericIds.filter(id => !translated(exerciseNames[id] ?? ''))).toEqual([]);
      expect(Object.keys(exerciseNames).filter(id => !genericIds.includes(id))).toEqual([]);
      // Make and model names read the same in every language; the others are French.
      const sameEverywhere = ['Half rack USP', 'Smith machine', 'Cybex Jungle Gym'];
      expect([...new Set(Object.values(SINCHON_NOTES))].filter(note => !sameEverywhere.includes(note) && !translated(gymNotes[note] ?? ''))).toEqual([]);
    });

    it(`${language}: has the same number of privacy sections and list items as French`, () => {
      expect(MESSAGES[language].privacy.sections.map(section => (typeof section.body === 'string' ? 1 : section.body.length)))
        .toEqual(MESSAGES.fr.privacy.sections.map(section => (typeof section.body === 'string' ? 1 : section.body.length)));
    });
  }

  it('fr: keeps the catalog’s French names (nothing to translate)', () => {
    expect(MESSAGES.fr.exerciseNames).toEqual({});
  });

  it('keeps the "- …" placeholders the review screen looks for in every specification template', () => {
    for (const language of LANGUAGES) {
      const spec = MESSAGES[language].review.spec.template({ summary: null, type: 'Bug', effort: 'S', screen: '/', version: 'abc', rationale: '', note: null });
      expect(spec).toContain('- …');
    }
  });
});

describe('dates and numbers', () => {
  const day = new Date(2026, 11, 8, 12); // Tuesday 8 December 2026

  it('follows the language', () => {
    expect(formatWeight(62.5)).toBe('62,5 kg');
    expect(formatDate(day)).toBe('mardi 8 décembre');
    applyLanguage('en');
    expect(formatWeight(62.5)).toBe('62.5 kg');
    expect(formatDate(day)).toBe('Tuesday, December 8');
    applyLanguage('ko');
    expect(formatMonth(day)).toBe('2026년 12월');
    applyLanguage('th');
    expect(formatMonth(day)).toContain('ธันวาคม');
  });

  it('starts the calendar week on Monday in every language', () => {
    expect(weekdayNames()).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D']);
    applyLanguage('ko');
    expect(weekdayNames()[0]).toBe('월');
    expect(weekdayNames()[6]).toBe('일');
  });
});
