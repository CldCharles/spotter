import { useCallback, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, ApiError } from '../lib/api';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { useI18n, useLanguageChange } from '../i18n/LanguageContext';
import { LanguageSelect } from '../i18n/LanguageSelect';
import { useAuth } from './AuthContext';
import { describeGoogleResult, goToGoogle, GoogleLogo, useGoogleEnabled, useGoogleResult } from './google';
import { invalidMessage } from '../lib/validate';

export function LoginPage() {
  const { login, startDemo } = useAuth();
  const { t } = useI18n();
  const googleResult = useGoogleResult();
  const google = useGoogleEnabled();
  const [error, setError] = useState(googleResult ? describeGoogleResult(googleResult) : '');
  const clearError = useCallback(() => setError(''), []);
  const [busy, setBusy] = useState(false);
  useLanguageChange(clearError);

  async function continueWithGoogle() {
    setBusy(true);
    setError('');
    const failure = await goToGoogle(() => api.startGoogle({ intent: 'login' }));
    if (failure) { setError(failure); setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setError(invalid); return; }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await login(String(form.get('username')), String(form.get('password')));
    } catch (failure) {
      setError(!(failure instanceof ApiError) ? t.login.offline
        : failure.code === 'INVALID_CREDENTIALS' ? t.login.wrongCredentials
        : failure.code === 'RATE_LIMITED' ? t.errors.codes.RATE_LIMITED
        : t.login.failed);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <Avatar pose="wave" className="mb-4 size-28" />
      <h1 className="mb-1 text-3xl font-bold">Spotter</h1>
      <p className="mb-8 text-muted">{t.login.tagline}</p>
      {google && (
        <>
          <Button className="w-full" onClick={() => void continueWithGoogle()} disabled={busy}><GoogleLogo /> {t.login.google}</Button>
          <p className="my-4 text-center text-sm text-muted">{t.login.orUsername}</p>
        </>
      )}
      <form noValidate onSubmit={submit} className="space-y-3">
        <input name="username" required autoComplete="username" autoCapitalize="none" placeholder={t.login.username} className="min-h-12 w-full rounded-xl bg-surface px-4 outline-none placeholder:text-muted" />
        <input name="password" type="password" required autoComplete="current-password" placeholder={t.login.password} className="min-h-12 w-full rounded-xl bg-surface px-4 outline-none placeholder:text-muted" />
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? t.login.submitting : t.login.submit}</Button>
      </form>
      <Link to="/inscription" className="mt-4 block text-center text-sm text-accent underline">{t.login.invitation}</Link>
      <div className="mt-8 space-y-2 border-t border-line pt-6 text-center">
        <Button className="w-full" onClick={startDemo}>{t.login.demo}</Button>
        <p className="text-sm text-muted">{t.login.demoNote}</p>
      </div>
      <LanguageSelect className="mt-6" />
    </main>
  );
}
