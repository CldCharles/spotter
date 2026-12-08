import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Copy, LogOut, Share2, Trash2, UserPlus } from 'lucide-react';
import type { Seats } from '../../shared/schemas';
import { GYMS, type GymId } from '../../shared/catalog';
import { useExercises } from '../exercises/ExercisesContext';
import { equipmentLabel, muscleLabel } from '../lib/format';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Message } from '../components/Message';
import { PageHeader } from '../components/PageHeader';
import { useI18n } from '../i18n/LanguageContext';
import { LanguageSelect } from '../i18n/LanguageSelect';
import { messages } from '../i18n/i18n';
import { api, ApiError, describeError } from '../lib/api';
import { invalidMessage } from '../lib/validate';
import { describeGoogleResult, goToGoogle, GoogleLogo, useGoogleEnabled, useGoogleResult } from '../auth/google';

const field = 'min-h-12 w-full rounded-xl bg-raised px-4 outline-none placeholder:text-muted';
const explain = (failure: unknown) =>
  failure instanceof ApiError && failure.code === 'INVALID_CREDENTIALS' ? messages().account.wrongPassword : describeError(failure);

export function AccountPage() {
  const { state, logout } = useAuth();
  const { t } = useI18n();
  const googleResult = useGoogleResult();
  const googleEnabled = useGoogleEnabled();
  if (state.status !== 'signed-in') return null;
  const { user, demo } = state;
  // An older copy of the user kept offline has no `hasPassword`: assume a password.
  const hasPassword = user.hasPassword !== false;

  return (
    <>
      <PageHeader title={t.account.title} subtitle={demo ? t.demo.guest : user.isOwner ? t.account.owner(user.username) : user.username} back="/" />
      <div className="space-y-4">
        <Card title={t.account.language}>
          <LanguageSelect />
        </Card>
        {user.isOwner && !demo && (
          <Link to="/revue" className="block rounded-2xl bg-surface p-4">
            <span className="block font-medium">{t.account.review}</span>
            <span className="text-sm text-muted">{t.account.reviewNote}</span>
          </Link>
        )}
        {user.isOwner && <Invitations />}
        <GymChoice />
        <Link to="/import" className="block rounded-2xl bg-surface p-4">
          <span className="block font-medium">{t.account.import}</span>
          <span className="text-sm text-muted">{t.account.importNote}</span>
        </Link>
        <Link to="/signaler" className="block rounded-2xl bg-surface p-4">
          <span className="block font-medium">{t.account.feedback}</span>
          <span className="text-sm text-muted">{t.account.feedbackNote}</span>
        </Link>
        <MyExercises />
        {!demo && (googleEnabled || user.google) && (
          <GoogleAccount result={googleResult === 'confirmed' ? null : googleResult} enabled={googleEnabled} hasPassword={hasPassword} />
        )}
        {hasPassword && <PasswordForm />}
        <div className="grid gap-2">
          <Link to="/confidentialite" className="rounded-2xl bg-surface p-4 text-sm">{t.account.privacy}</Link>
          <Button onClick={() => void logout()}><LogOut size={18} /> {t.account.logout}</Button>
        </div>
        {!user.isOwner && !demo && (hasPassword ? <DeleteAccount /> : <DeleteGoogleAccount confirmed={googleResult === 'confirmed'} enabled={googleEnabled} />)}
      </div>
    </>
  );
}

/** Owner only: places left, and a single-use invitation link to send to a friend. */
function Invitations() {
  const { t } = useI18n();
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
    const text = t.account.invite.shareText(invitation.link);
    if (navigator.share) await navigator.share({ title: t.account.invite.shareTitle, text }).catch(() => undefined);
    else await navigator.clipboard.writeText(text).then(() => setMessage(t.common.linkCopied), () => setMessage(text));
  }

  const full = seats !== null && seats.used >= seats.max;
  return (
    <Card title={t.account.invite.title}>
      <p className="mb-3 text-sm text-muted">
        {seats ? t.account.invite.accounts(seats.used, seats.max) : '…'} {t.account.invite.singleUse}
      </p>
      {invitation && (
        <div className="mb-3 space-y-2 rounded-xl bg-accent-soft p-3">
          <p className="text-center text-2xl font-bold tracking-widest text-accent">{invitation.code}</p>
          <p className="break-all text-center text-xs text-muted">{invitation.link}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => void share()}><Share2 size={18} /> {t.common.share}</Button>
            <Button onClick={() => void navigator.clipboard.writeText(invitation.link).then(() => setMessage(t.common.linkCopied))}><Copy size={18} /> {t.common.copy}</Button>
          </div>
          <p className="text-xs text-muted">{t.account.invite.writeDown}</p>
        </div>
      )}
      {message && <p role="status" className="mb-3 text-sm text-muted">{message}</p>}
      <Button variant="primary" className="w-full" onClick={() => void create()} disabled={full}>
        <UserPlus size={18} /> {full ? t.account.invite.full : t.account.invite.create}
      </Button>
    </Card>
  );
}

function PasswordForm() {
  const { t } = useI18n();
  const [message, setMessage] = useState<{ tone: 'muted' | 'error'; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const invalid = invalidMessage(form);
    if (invalid) { setMessage({ tone: 'error', text: invalid }); return; }
    const data = new FormData(form);
    const next = String(data.get('next'));
    if (next !== String(data.get('confirmation'))) { setMessage({ tone: 'error', text: t.account.password.mismatch }); return; }
    try {
      await api.changePassword(String(data.get('current')), next);
      form.reset();
      setMessage({ tone: 'muted', text: t.account.password.changed });
    } catch (failure) {
      setMessage({ tone: 'error', text: explain(failure) });
    }
  }

  return (
    <Card title={t.account.password.title}>
      <form noValidate onSubmit={submit} className="space-y-2">
        <input name="current" type="password" required autoComplete="current-password" placeholder={t.account.password.current} className={field} />
        <input name="next" type="password" required minLength={12} autoComplete="new-password" placeholder={t.account.password.next} className={field} />
        <input name="confirmation" type="password" required minLength={12} autoComplete="new-password" placeholder={t.account.password.confirmation} className={field} />
        {message && <Message tone={message.tone}>{message.text}</Message>}
        <Button type="submit" className="w-full">{t.account.password.submit}</Button>
      </form>
    </Card>
  );
}

/** Deletes the account and all its data, after the password and a confirmation. */
function DeleteAccount() {
  const { forget } = useAuth();
  const { t } = useI18n();
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = invalidMessage(event.currentTarget);
    if (invalid) { setError(invalid); return; }
    const password = String(new FormData(event.currentTarget).get('password'));
    if (!window.confirm(t.account.delete.confirm)) return;
    try {
      await api.deleteAccount(password);
      forget();
    } catch (failure) {
      setError(explain(failure));
    }
  }

  return (
    <Card title={t.account.delete.title}>
      <form noValidate onSubmit={submit} className="space-y-2">
        <p className="text-sm text-muted">{t.account.delete.note}</p>
        <input name="password" type="password" required autoComplete="current-password" placeholder={t.account.delete.password} className={field} />
        {error && <Message tone="error">{error}</Message>}
        <Button type="submit" variant="danger" className="w-full">{t.account.delete.submit}</Button>
      </form>
    </Card>
  );
}

/** Link a Google account to sign in with it, or unlink it (only if a password remains). */
function GoogleAccount({ result, enabled, hasPassword }: { result: string | null; enabled: boolean; hasPassword: boolean }) {
  const { state, unlinkGoogle } = useAuth();
  const { t } = useI18n();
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
    if (!window.confirm(t.account.google.unlinkConfirm)) return;
    setMessage(null);
    try { await unlinkGoogle(); }
    catch (failure) { setMessage({ tone: 'error', text: describeError(failure) }); }
  }

  return (
    <Card title={t.account.google.title}>
      {google ? (
        <>
          <p className="mb-3 flex items-center gap-2 text-sm"><GoogleLogo /> {t.account.google.linkedTo(google.email)}</p>
          {!hasPassword
            ? <p className="text-sm text-muted">{t.account.google.onlyWay}</p>
            : <Button className="w-full" onClick={() => void unlink()}>{t.account.google.unlink}</Button>}
        </>
      ) : (
        <form noValidate onSubmit={link} className="space-y-2">
          <p className="text-sm text-muted">{t.account.google.linkNote}</p>
          <input name="password" type="password" required autoComplete="current-password" placeholder={t.account.password.current} className={field} />
          <Button type="submit" className="w-full" disabled={busy || !enabled}><GoogleLogo /> {t.account.google.link}</Button>
        </form>
      )}
      {message && <div className="mt-3"><Message tone={message.tone}>{message.text}</Message></div>}
    </Card>
  );
}

/** For an account created with Google (no password): confirm with Google, then delete. */
function DeleteGoogleAccount({ confirmed, enabled }: { confirmed: boolean; enabled: boolean }) {
  const { forget } = useAuth();
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setError('');
    const failure = await goToGoogle(() => api.startGoogleAccount({ intent: 'confirm' }));
    if (failure) { setError(failure); setBusy(false); }
  }

  async function remove() {
    if (!window.confirm(t.account.delete.confirm)) return;
    try {
      await api.deleteAccount();
      forget();
    } catch (failure) {
      setError(failure instanceof ApiError && failure.code === 'INVALID_CREDENTIALS' ? t.account.delete.googleExpired : describeError(failure));
    }
  }

  return (
    <Card title={t.account.delete.title}>
      <p className="mb-3 text-sm text-muted">{t.account.delete.note}</p>
      {confirmed
        ? <Button variant="danger" className="w-full" onClick={() => void remove()}>{t.account.delete.final}</Button>
        : <Button className="w-full" onClick={() => void confirm()} disabled={busy || !enabled}><GoogleLogo /> {t.account.delete.withGoogle}</Button>}
      {!confirmed && <p className="mt-2 text-xs text-muted">{t.account.delete.googleNote}</p>}
      {error && <div className="mt-3"><Message tone="error">{error}</Message></div>}
    </Card>
  );
}

/** The gym decides which machines are offered (generic exercises are always there). */
function GymChoice() {
  const { state, setGym } = useAuth();
  const { t } = useI18n();
  const [error, setError] = useState('');
  if (state.status !== 'signed-in') return null;

  async function change(value: string) {
    setError('');
    try { await setGym(value === '' ? null : (value as GymId)); }
    catch (failure) { setError(describeError(failure)); }
  }

  return (
    <Card title={t.account.gym.title}>
      <select
        value={state.user.gym ?? ''}
        onChange={event => void change(event.target.value)}
        aria-label={t.account.gym.title}
        className="min-h-12 w-full rounded-xl bg-raised px-3"
      >
        {Object.entries(GYMS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        <option value="">{t.account.gym.other}</option>
      </select>
      <p className="mt-2 text-sm text-muted">{t.account.gym.note}</p>
      {error && <Message tone="error">{error}</Message>}
    </Card>
  );
}

/** Exercises the user created; one still used in a program or a workout cannot be deleted. */
function MyExercises() {
  const { custom, removeCustom } = useExercises();
  const { t } = useI18n();
  const [error, setError] = useState('');
  if (custom.length === 0) return null;

  async function remove(id: string, name: string) {
    if (!window.confirm(t.account.exercises.confirmDelete(name))) return;
    setError('');
    try { await removeCustom(id); }
    catch (failure) { setError(describeError(failure)); }
  }

  return (
    <Card title={t.account.exercises.title}>
      <ul className="divide-y divide-line">
        {custom.map(exercise => (
          <li key={exercise.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block">{exercise.name}</span>
              <span className="text-muted">{muscleLabel(exercise.muscle)} · {equipmentLabel(exercise.equipment)}</span>
            </span>
            <button type="button" aria-label={t.account.exercises.deleteLabel(exercise.name)} onClick={() => void remove(exercise.id, exercise.name)} className="-m-2 grid size-11 place-items-center text-muted"><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
      {error && <Message tone="error">{error}</Message>}
    </Card>
  );
}
