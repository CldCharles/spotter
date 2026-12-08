import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/LanguageContext';

/** Reminds a guest that this is the demo, with a way out. */
export function DemoBanner() {
  const { state, logout } = useAuth();
  const { t } = useI18n();
  if (state.status !== 'signed-in' || !state.demo) return null;

  return (
    <div className="flex items-center gap-3 bg-accent px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm text-accent-ink">
      <p className="flex-1">{t.demo.banner}</p>
      <button type="button" onClick={() => void logout()} className="min-h-10 rounded-lg bg-white/15 px-3 font-semibold">{t.demo.leave}</button>
    </div>
  );
}
