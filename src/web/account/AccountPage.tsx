import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Copy, LogOut, Share2, UserPlus } from 'lucide-react';
import type { Seats } from '../../shared/schemas';
import { GYMS, type GymId } from '../../shared/catalog';
import { useExercises } from '../exercises/ExercisesContext';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '../lib/format';
import { Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { api, ApiError, describeError } from '../lib/api';
import { invalidMessage } from '../lib/validate';
import { describeGoogleResult, goToGoogle, GoogleLogo, useGoogleEnabled, useGoogleResult } from '../auth/google';

const field = 'min-h-12 w-full rounded-xl bg-raised px-4 outline-none placeholder:text-muted';
const explain = (failure: unknown) =>
  failure instanceof ApiError && failure.code === 'INVALID_CREDENTIALS' ? 'Mot de passe actuel incorrect.' : describeError(failure);

export function AccountPage() {
  const { state, logout } = useAuth();
  const googleResult = useGoogleResult();
  const googleEnabled = useGoogleEnabled();
  if (state.status !== 'signed-in') return null;
  const { user, demo } = state;
  // An older copy of the user kept offline has no `hasPassword`: assume a password.
  const hasPassword = user.hasPassword !== false;

  return (
    <>
      <PageHeader title="Mon compte" subtitle={user.isOwner ? `${user.username} · propriétaire` : user.username} back="/" />
      <div className="space-y-4">
        {user.isOwner && !demo && (
          <Link to="/revue" className="block rounded-2xl bg-surface p-4">
            <span className="block font-medium">File de revue</span>
            <span className="text-sm text-muted">Les signalements et idées triés, à accepter ou refuser.</span>
          </Link>
        )}
        {user.isOwner && <Invitations />}
        <GymChoice />
        <Link to="/import" className="block rounded-2xl bg-surface p-4">
          <span className="block font-medium">Importer depuis Strong</span>
          <span className="text-sm text-muted">Ton historique, ton calendrier et tes programmes, à partir d’un export de l’app Strong.</span>
        </Link>
        <Link to="/signaler" className="block rounded-2xl bg-surface p-4">
          <span className="block font-medium">Signaler un bug ou suggérer une idée</span>
          <span className="text-sm text-muted">Et suivre ce que deviennent tes signalements.</span>
        </Link>
        <MyExercises />
        {!demo && (googleEnabled || user.google) && (
          <GoogleAccount result={googleResult === 'confirmed' ? null : googleResult} enabled={googleEnabled} hasPassword={hasPassword} />
        )}
        {hasPassword && <PasswordForm />}
        <div className="grid gap-2">
          <Link to="/confidentialite" className="rounded-2xl bg-surface p-4 text-sm">Notice de confidentialité</Link>
          <Button onClick={() => void logout()}><LogOut size={18} /> Se déconnecter</Button>
        </div>
        {!user.isOwner && !demo && (hasPassword ? <DeleteAccount /> : <DeleteGoogleAccount confirmed={googleResult === 'confirmed'} enabled={googleEnabled} />)}
      </div>
    </>
  );
}

/** Owner only: places left, and a single-use invitation link to send to a friend. */
function Invitations() {
  const [seats, setSeats] = useState<Seats | null>(null);
  const [invitation, setInvitation] = useState<{ code: string; link: string } | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => { api.seats().then(setSeats).catch(() => undefined); }, []);

  async function create() {
    setMessage('');
    try {
      const { code, seats: updated } = await api.createInvitation();
      setInvitation({ code, link: `${location.origin}/inscription?code=${code}` });
      setSeats(updated);
    } catch (failure) {
      setMessage(describeError(failure));
    }
  }

  async function share() {
    if (!invitation) return;
    const text = `Rejoins-moi sur Spotter, mon carnet d’entraînement : ${invitation.link}`;
    if (navigator.share) await navigator.share({ title: 'Invitation Spotter', text }).catch(() => undefined);
    else await navigator.clipboard.writeText(text).then(() => setMessage('Lien copié.'), () => setMessage(text));
  }

  const full = seats !== null && seats.used >= seats.max;
  return (
    <Card title="Inviter des amis">
      <p className="mb-3 text-sm text-muted">
        {seats ? `${seats.used} compte${seats.used > 1 ? 's' : ''} sur ${seats.max}.` : '…'} Chaque invitation sert une seule fois.
      </p>
      {invitation && (
        <div className="mb-3 space-y-2 rounded-xl bg-accent-soft p-3">
          <p className="text-center text-2xl font-bold tracking-widest text-accent">{invitation.code}</p>
          <p className="break-all text-center text-xs text-muted">{invitation.link}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => void share()}><Share2 size={18} /> Partager</Button>
            <Button onClick={() => void navigator.clipboard.writeText(invitation.link).then(() => setMessage('Lien copié.'))}><Copy size={18} /> Copier</Button>
          </div>
          <p className="text-xs text-muted">Note-le maintenant : le code n’est plus affiché ensuite.</p>
        </div>
      )}
      {message && <p role="status" className="mb-3 text-sm text-muted">{message}</p>}
      <Button variant="primary" className="w-full" onClick={() => void create()} disabled={full}>
        <UserPlus size={18} /> {full ? 'Plus de place disponible' : 'Créer une invitation'}
      </Button>
    </Card>
  );
}

function PasswordForm() {
  const [message, setMessage] = useState<{ tone: 'muted' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const invalid = invalidMessage(form);
    if (invalid) { setMessage({ tone: 'error', text: invalid }); return; }
    const data = new FormData(form);
    const next = String(data.get('next'));
    if (next !== String(data.get('confirmation'))) { setMessage({ tone: 'error', text: 'Les deux mots de passe ne correspondent pas.' }); return; }
    try {
      await api.changePassword(String(data.get('current')), next);
      form.reset();
      setMessage({ tone: 'muted', text: 'Mot de passe changé. Tes autres appareils sont déconnectés.' });
    } catch (failure) {
      setMessage({ tone: 'error', text: explain(failure) });
    }
  }

  return (
    <Card title="Changer de mot de passe">
      <form noValidate onSubmit={submit} className="space-y-2">
        <input name="current" type="password" required autoComplete="current-password" placeholder="Mot de passe actuel" className={field} />
        <input name="next" type="password" required minLength={12} autoComplete="new-password" placeholder="Nouveau (12 caractères minimum)" className={field} />
        <input name="confirmation" type="password" required minLength={12} autoComplete="new-password" placeholder="Confirmer le nouveau" className={field} />
        {message && <Message tone={message.tone}>{message.text}</Message>}
        <Button type="submit" className="w-full">Changer</Button>
      </form>
    </Card>
  );
}

/** Deletes the account and all its data, after the password and a confirmation. */
function DeleteAccount() {
  const { forget } = useAuth();
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setError(invalid); return; }
    const password = String(new FormData(event.currentTarget).get('password'));
    if (!window.confirm('Supprimer définitivement ton compte, tes programmes, tes séances et tes mesures ?')) return;
    try {
      await api.deleteAccount(password);
      forget();
    } catch (failure) {
      setError(explain(failure));
    }
  }

  return (
    <Card title="Supprimer mon compte">
      <form noValidate onSubmit={submit} className="space-y-2">
        <p className="text-sm text-muted">Efface immédiatement ton compte et toutes tes données. Impossible à annuler.</p>
        <input name="password" type="password" required autoComplete="current-password" placeholder="Mot de passe" className={field} />
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="danger" className="w-full">Supprimer mon compte</Button>
      </form>
    </Card>
  );
}

/** Link a Google account to sign in with it, or unlink it (only if a password remains). */
function GoogleAccount({ result, enabled, hasPassword }: { result: string | null; enabled: boolean; hasPassword: boolean }) {
  const { state, unlinkGoogle } = useAuth();
  const [message, setMessage] = useState<{ tone: 'muted' | 'error'; text: string } | null>(
    result ? { tone: result === 'linked' ? 'muted' : 'error', text: describeGoogleResult(result) } : null,
  );
  const [busy, setBusy] = useState(false);
  if (state.status !== 'signed-in') return null;
  const { google } = state.user;

  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setMessage({ tone: 'error', text: invalid }); return; }
    const password = String(new FormData(event.currentTarget).get('password'));
    setBusy(true);
    setMessage(null);
    const failure = await goToGoogle(() => api.startGoogleAccount({ intent: 'link', password }));
    if (failure) { setMessage({ tone: 'error', text: failure }); setBusy(false); }
  }

  async function unlink() {
    if (!window.confirm('Délier ton compte Google ? Tu te connecteras avec ton identifiant et ton mot de passe ; tes autres appareils seront déconnectés.')) return;
    setMessage(null);
    try { await unlinkGoogle(); }
    catch (failure) { setMessage({ tone: 'error', text: describeError(failure) }); }
  }

  return (
    <Card title="Compte Google">
      {google ? (
        <>
          <p className="mb-3 flex items-center gap-2 text-sm"><GoogleLogo /> Relié à {google.email ?? 'un compte Google'}.</p>
          {!hasPassword
            ? <p className="text-sm text-muted">Ton compte n’a pas de mot de passe : Google est ta façon de te connecter, il reste donc relié.</p>
            : <Button className="w-full" onClick={() => void unlink()}>Délier</Button>}
        </>
      ) : (
        <>
          <form noValidate onSubmit={link} className="space-y-2">
            <p className="text-sm text-muted">Pour te connecter avec Google au lieu de ton mot de passe. Ton mot de passe continue de marcher.</p>
            <input name="password" type="password" required autoComplete="current-password" placeholder="Mot de passe actuel" className={field} />
            <Button type="submit" className="w-full" disabled={busy || !enabled}><GoogleLogo /> Relier mon compte Google</Button>
          </form>
        </>
      )}
      {message && <div className="mt-3"><Message tone={message.tone}>{message.text}</Message></div>}
    </Card>
  );
}

/** For an account created with Google (no password): confirm with Google, then delete. */
function DeleteGoogleAccount({ confirmed, enabled }: { confirmed: boolean; enabled: boolean }) {
  const { forget } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setError('');
    const failure = await goToGoogle(() => api.startGoogleAccount({ intent: 'confirm' }));
    if (failure) { setError(failure); setBusy(false); }
  }

  async function remove() {
    if (!window.confirm('Supprimer définitivement ton compte, tes programmes, tes séances et tes mesures ?')) return;
    try {
      await api.deleteAccount();
      forget();
    } catch (failure) {
      setError(failure instanceof ApiError && failure.code === 'INVALID_CREDENTIALS'
        ? 'La confirmation avec Google a expiré (10 minutes). Recommence.'
        : describeError(failure));
    }
  }

  return (
    <Card title="Supprimer mon compte">
      <p className="mb-3 text-sm text-muted">Efface immédiatement ton compte et toutes tes données. Impossible à annuler.</p>
      {confirmed
        ? <Button variant="danger" className="w-full" onClick={() => void remove()}>Supprimer définitivement</Button>
        : <Button className="w-full" onClick={() => void confirm()} disabled={busy || !enabled}><GoogleLogo /> Confirmer avec Google</Button>}
      {!confirmed && <p className="mt-2 text-xs text-muted">Ton compte n’a pas de mot de passe : Google confirme que c’est bien toi.</p>}
      {error && <div className="mt-3"><Message tone="error">{error}</Message></div>}
    </Card>
  );
}

/** The gym decides which machines are offered (generic exercises are always there). */
function GymChoice() {
  const { state, setGym } = useAuth();
  const [error, setError] = useState('');
  if (state.status !== 'signed-in') return null;

  async function change(value: string) {
    setError('');
    try { await setGym(value === '' ? null : (value as GymId)); }
    catch (failure) { setError(describeError(failure)); }
  }

  return (
    <Card title="Ma salle">
      <select
        value={state.user.gym ?? ''}
        onChange={event => void change(event.target.value)}
        aria-label="Ma salle"
        className="min-h-12 w-full rounded-xl bg-raised px-3"
      >
        {Object.entries(GYMS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        <option value="">Autre salle (exercices génériques)</option>
      </select>
      <p className="mt-2 text-sm text-muted">Les machines de ta salle s’ajoutent aux exercices classiques : barre, haltères, poulie, machines courantes.</p>
      {error && <Message tone="error">{error}</Message>}
    </Card>
  );
}

/** Exercises the user created; one still used in a program or a workout cannot be deleted. */
function MyExercises() {
  const { custom, removeCustom } = useExercises();
  const [error, setError] = useState('');
  if (custom.length === 0) return null;

  async function remove(id: string, name: string) {
    if (!window.confirm(`Supprimer l’exercice « ${name} » ?`)) return;
    setError('');
    try { await removeCustom(id); }
    catch (failure) {
      setError(failure instanceof ApiError && failure.code === 'EXERCISE_IN_USE'
        ? 'Cet exercice est encore utilisé dans un programme ou une séance.'
        : describeError(failure));
    }
  }

  return (
    <Card title="Mes exercices">
      <ul className="divide-y divide-line">
        {custom.map(exercise => (
          <li key={exercise.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block">{exercise.name}</span>
              <span className="text-muted">{MUSCLE_LABELS[exercise.muscle]} · {EQUIPMENT_LABELS[exercise.equipment]}</span>
            </span>
            <button type="button" aria-label={`Supprimer ${exercise.name}`} onClick={() => void remove(exercise.id, exercise.name)} className="-m-2 grid size-11 place-items-center text-muted"><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
      {error && <Message tone="error">{error}</Message>}
    </Card>
  );
}
