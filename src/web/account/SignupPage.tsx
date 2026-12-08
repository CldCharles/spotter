import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Seats } from '../../shared/schemas';
import { useAuth } from '../auth/AuthContext';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { useI18n, useLanguageChange } from '../i18n/LanguageContext';
import { LanguageSelect } from '../i18n/LanguageSelect';
import { api, ApiError, describeError } from '../lib/api';
import { describeGoogleResult, goToGoogle, GoogleLogo, useGoogleEnabled, useGoogleResult } from '../auth/google';
import { invalidMessage } from '../lib/validate';

const field = 'min-h-12 w-full rounded-xl bg-surface px-4 outline-none ring-1 ring-line placeholder:text-muted';

/** Sign-up with an invitation code (the link a friend received fills it in). */
export function SignupPage() {
  const { signup } = useAuth();
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [seats, setSeats] = useState<Seats | null>(null);
  const googleResult = useGoogleResult();
  const google = useGoogleEnabled();
  const [method, setMethod] = useState<'google' | 'password'>('google');
  const withGoogle = google && method === 'google';
  const [error, setError] = useState(googleResult ? describeGoogleResult(googleResult) : '');
  const [busy, setBusy] = useState(false);
  const clearError = useCallback(() => setError(''), []);
  useLanguageChange(clearError);

  useEffect(() => { api.seats().then(setSeats).catch(() => setSeats(null)); }, []);
  const full = seats !== null && seats.used >= seats.max;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setError(invalid); return; }
    const form = new FormData(event.currentTarget);
    if (withGoogle) {
      setBusy(true);
      setError('');
      const failure = await goToGoogle(() => api.startGoogle({ intent: 'signup', code: String(form.get('code')), username: String(form.get('username')) }));
      if (failure) { setError(failure); setBusy(false); }
      return;
    }
    const password = String(form.get('password'));
    if (password !== String(form.get('confirmation'))) { setError(t.signup.mismatch); return; }
    setBusy(true);
    setError('');
    try {
      await signup(String(form.get('code')), String(form.get('username')), password);
    } catch (failure) {
      // Here, refused input can only be the username or the password: say what is expected.
      setError(failure instanceof ApiError && failure.code === 'INVALID_INPUT' ? t.signup.invalidInput : describeError(failure));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-8">
      <Avatar pose="wave" className="mb-4 size-24" />
      <h1 className="mb-1 text-3xl font-bold">{t.signup.title}</h1>
      <p className="mb-6 text-muted">
        {t.signup.inviteOnly}{seats && ` ${t.signup.seatsLeft(seats.max - seats.used, seats.max)}`}
      </p>
      {full && <Message tone="error">{t.signup.full}</Message>}
      <form noValidate onSubmit={submit} className="space-y-3">
        <input name="code" required defaultValue={params.get('code') ?? ''} autoCapitalize="characters" autoComplete="off" placeholder={t.signup.code} className={field} />
        <input name="username" required minLength={3} maxLength={32} autoCapitalize="none" autoComplete="username" placeholder={t.signup.username} className={field} />
        {google && (
          <div role="radiogroup" aria-label={t.signup.method} className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1 text-sm">
            {(['google', 'password'] as const).map(choice => (
              <button key={choice} type="button" role="radio" aria-checked={method === choice} onClick={() => setMethod(choice)}
                className={`min-h-10 rounded-lg ${method === choice ? 'bg-raised font-medium' : 'text-muted'}`}>
                {choice === 'google' ? t.signup.withGoogle : t.signup.withPassword}
              </button>
            ))}
          </div>
        )}
        {!withGoogle && (
          <>
            <input name="password" type="password" required minLength={12} autoComplete="new-password" placeholder={t.signup.password} className={field} />
            <input name="confirmation" type="password" required minLength={12} autoComplete="new-password" placeholder={t.signup.confirmation} className={field} />
          </>
        )}
        <label className="flex items-start gap-3 py-1 text-sm">
          <input name="consent" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-accent" />
          <span>{t.signup.consentBefore}<Link to="/confidentialite" className="text-accent underline">{t.signup.consentLink}</Link>{t.signup.consentAfter}</span>
        </label>
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || full}>
          {withGoogle ? <><GoogleLogo /> {t.signup.google}</> : busy ? t.signup.submitting : t.signup.submit}
        </Button>
        {withGoogle && <p className="text-center text-xs text-muted">{t.signup.googleNote}</p>}
      </form>
      <Link to="/" className="mt-6 text-center text-sm text-muted underline">{t.signup.haveAccount}</Link>
      <LanguageSelect className="mt-6" />
    </main>
  );
}
