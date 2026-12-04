import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Seats } from '../../shared/schemas';
import { useAuth } from '../auth/AuthContext';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { Message } from '../components/Message';
import { api, ApiError, describeError } from '../lib/api';

const ERRORS: Record<string, string> = {
  INVALID_INVITATION: 'Ce code d’invitation n’existe pas ou a déjà servi.',
  NO_SEATS: 'Il n’y a plus de place pour le moment.',
  USERNAME_TAKEN: 'Cet identifiant est déjà pris.',
  RATE_LIMITED: 'Trop de tentatives. Réessaie dans 15 minutes.',
  INVALID_INPUT: 'Identifiant de 3 à 32 caractères (lettres, chiffres, . _ -) et mot de passe de 12 caractères minimum.',
};

const field = 'min-h-12 w-full rounded-xl bg-surface px-4 outline-none ring-1 ring-line placeholder:text-muted';

/** Sign-up with an invitation code (the link a friend received fills it in). */
export function SignupPage() {
  const { signup } = useAuth();
  const [params] = useSearchParams();
  const [seats, setSeats] = useState<Seats | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.seats().then(setSeats).catch(() => setSeats(null)); }, []);
  const full = seats !== null && seats.used >= seats.max;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    if (password !== String(form.get('confirmation'))) { setError('Les deux mots de passe ne correspondent pas.'); return; }
    setBusy(true);
    setError('');
    try {
      await signup(String(form.get('code')), String(form.get('username')), password);
    } catch (failure) {
      setError(failure instanceof ApiError ? ERRORS[failure.code] ?? describeError(failure) : describeError(failure));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-8">
      <Avatar pose="wave" className="mb-4 size-24" />
      <h1 className="mb-1 text-3xl font-bold">Rejoindre Spotter</h1>
      <p className="mb-6 text-muted">
        Sur invitation uniquement.{seats && ` ${seats.max - seats.used} place${seats.max - seats.used > 1 ? 's' : ''} restante${seats.max - seats.used > 1 ? 's' : ''} sur ${seats.max}.`}
      </p>
      {full && <Message tone="error">Toutes les places sont prises pour le moment.</Message>}
      <form onSubmit={submit} className="space-y-3">
        <input name="code" required defaultValue={params.get('code') ?? ''} autoCapitalize="characters" autoComplete="off" placeholder="Code d’invitation (ex. K7QP-M2XD)" className={field} />
        <input name="username" required minLength={3} maxLength={32} autoCapitalize="none" autoComplete="username" placeholder="Identifiant" className={field} />
        <input name="password" type="password" required minLength={12} autoComplete="new-password" placeholder="Mot de passe (12 caractères minimum)" className={field} />
        <input name="confirmation" type="password" required minLength={12} autoComplete="new-password" placeholder="Confirmer le mot de passe" className={field} />
        <label className="flex items-start gap-3 py-1 text-sm">
          <input name="consent" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-accent" />
          <span>J’accepte que mes données d’entraînement soient enregistrées comme décrit dans la <Link to="/confidentialite" className="text-accent underline">notice de confidentialité</Link>.</span>
        </label>
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="primary" className="w-full" disabled={busy || full}>{busy ? 'Création…' : 'Créer mon compte'}</Button>
      </form>
      <Link to="/" className="mt-6 text-center text-sm text-muted underline">J’ai déjà un compte</Link>
    </main>
  );
}
