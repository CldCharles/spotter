import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, ApiError } from '../lib/api';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { useAuth } from './AuthContext';
import { describeGoogleResult, goToGoogle, GoogleLogo, useGoogleEnabled, useGoogleResult } from './google';
import { invalidMessage } from '../lib/validate';

const ERRORS: Record<string, string> = {
  INVALID_CREDENTIALS: 'Identifiant ou mot de passe incorrect.',
  RATE_LIMITED: 'Trop de tentatives. Réessaie dans 15 minutes.',
};

export function LoginPage() {
  const { login, startDemo } = useAuth();
  const googleResult = useGoogleResult();
  const google = useGoogleEnabled();
  const [error, setError] = useState(googleResult ? describeGoogleResult(googleResult) : '');
  const [busy, setBusy] = useState(false);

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
      setError(failure instanceof ApiError ? ERRORS[failure.code] ?? 'Connexion impossible.' : 'Pas de connexion internet.');
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <Avatar pose="wave" className="mb-4 size-28" />
      <h1 className="mb-1 text-3xl font-bold">Spotter</h1>
      <p className="mb-8 text-muted">Ton carnet d’entraînement.</p>
      {google && (
        <>
          <Button className="w-full" onClick={() => void continueWithGoogle()} disabled={busy}><GoogleLogo /> Continuer avec Google</Button>
          <p className="my-4 text-center text-sm text-muted">ou avec ton identifiant</p>
        </>
      )}
      <form noValidate onSubmit={submit} className="space-y-3">
        <input name="username" required autoComplete="username" autoCapitalize="none" placeholder="Identifiant" className="min-h-12 w-full rounded-xl bg-surface px-4 outline-none placeholder:text-muted" />
        <input name="password" type="password" required autoComplete="current-password" placeholder="Mot de passe" className="min-h-12 w-full rounded-xl bg-surface px-4 outline-none placeholder:text-muted" />
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</Button>
      </form>
      <Link to="/inscription" className="mt-4 block text-center text-sm text-accent underline">J’ai un code d’invitation</Link>
      <div className="mt-8 space-y-2 border-t border-line pt-6 text-center">
        <Button className="w-full" onClick={startDemo}>Essayer la démo</Button>
        <p className="text-sm text-muted">Sans compte, avec des données fictives. Rien n’est envoyé au serveur.</p>
      </div>
    </main>
  );
}
