import { Languages } from 'lucide-react';
import { isLanguage, LANGUAGE_NAMES, LANGUAGES } from './languages';
import { useI18n } from './LanguageContext';

/** Language picker: each language is written in itself, so anyone finds theirs. */
export function LanguageSelect({ className = '' }: { className?: string }) {
  const { language, setLanguage, t } = useI18n();
  return (
    <label className={`flex items-center gap-2 ${className}`}>
      <Languages size={18} aria-hidden className="shrink-0 text-muted" />
      <span className="sr-only">{t.account.language}</span>
      <select
        value={language}
        onChange={event => { if (isLanguage(event.target.value)) setLanguage(event.target.value); }}
        className="min-h-12 w-full rounded-xl bg-raised px-3"
      >
        {LANGUAGES.map(code => <option key={code} value={code} lang={code}>{LANGUAGE_NAMES[code]}</option>)}
      </select>
    </label>
  );
}
