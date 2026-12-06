import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, ApiError, describeError } from '../lib/api';

// Sign-in with Google, on the app's side: the server gives the Google address to go to, and
// sends the browser back to a screen of the app with `?google=<result>`.

/** What each result of a trip to Google means for the person. */
const RESULTS: Record<string, string> = {
  GOOGLE_EXPIRED: 'La connexion avec Google a expiré. Réessaie.',
  GOOGLE_CANCELLED: 'Connexion avec Google annulée.',
  GOOGLE_FAILED: 'Google n’a pas pu confirmer ton identité. Réessaie.',
  GOOGLE_UNKNOWN: 'Aucun compte Spotter n’est relié à ce compte Google. Connecte-toi avec ton identifiant puis relie Google dans Mon compte, ou crée un compte avec un code d’invitation.',
  GOOGLE_TAKEN: 'Ce compte Google est déjà relié à un autre compte Spotter.',
  GOOGLE_MISMATCH: 'Ce n’est pas le compte Google relié à ton compte Spotter.',
  GOOGLE_ALREADY_LINKED: 'Un compte Google est déjà relié : délie-le d’abord.',
  INVALID_CREDENTIALS: 'Mot de passe incorrect.',
  INVALID_INVITATION: 'Ce code d’invitation n’existe pas ou a déjà servi.',
  NO_SEATS: 'Il n’y a plus de place pour le moment.',
  USERNAME_TAKEN: 'Cet identifiant est déjà pris.',
  RATE_LIMITED: 'Trop de tentatives. Réessaie dans 15 minutes.',
  linked: 'Ton compte Google est relié : tu peux maintenant te connecter avec lui.',
};

export function describeGoogleResult(result: string): string {
  return RESULTS[result] ?? 'La connexion avec Google n’a pas abouti.';
}

/** Whether the server offers sign-in with Google (hidden when unreachable). */
export function useGoogleEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { api.authOptions().then(options => setEnabled(options.google), () => setEnabled(false)); }, []);
  return enabled;
}

/** The `?google=` result this screen was opened with, removed from the address once read. */
export function useGoogleResult(): string | null {
  const [params, setParams] = useSearchParams();
  const [result] = useState(() => params.get('google'));
  useEffect(() => {
    if (!params.has('google')) return;
    const next = new URLSearchParams(params);
    next.delete('google');
    setParams(next, { replace: true });
  }, [params, setParams]);
  return result;
}

/** Asks the server where to go, then leaves the app for Google. Returns an error to show, if any. */
export async function goToGoogle(start: () => Promise<{ url: string }>): Promise<string> {
  try {
    const { url } = await start();
    window.location.assign(url);
    return '';
  } catch (failure) {
    const known = failure instanceof ApiError ? RESULTS[failure.code] : undefined;
    return known ?? describeError(failure);
  }
}

/** Google's "G", in its colors. */
export function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
