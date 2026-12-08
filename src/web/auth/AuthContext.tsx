import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../../shared/schemas';
import type { GymId } from '../../shared/catalog';
import { api, ApiError, SESSION_EXPIRED } from '../lib/api';
import { clearScope, readJson, setStorageScope, writeJson } from '../lib/storage';
import { enterDemo, isDemo, leaveDemo } from '../demo/demoMode';

// Who is signed in. The session itself lives in an HttpOnly cookie that JavaScript cannot
// read: the app only asks the server "who am I?" and remembers the answer.
// A guest can also try the app in demo mode, with fictional data that never leaves the browser.

type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: CurrentUser; demo: boolean };

interface AuthContextValue {
  state: AuthState;
  login: (username: string, password: string) => Promise<void>;
  signup: (code: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setGym: (gym: GymId | null) => Promise<void>;
  unlinkGoogle: () => Promise<void>;
  /** After the account was deleted: forget the user on this phone. */
  forget: () => void;
  startDemo: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** The last signed-in user, to open the app offline in the gym. Not a secret: no token. */
const LAST_USER = 'spotter-last-user';
/** The guest of the demo; screens show "Invité" in the language in use (t.demo.guest). */
const DEMO_USER: CurrentUser = { id: 0, username: 'guest', isOwner: false, gym: 'gymbox-sinchon-1', google: null, hasPassword: true };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  /** Every user has their own data on the phone: scope it before any screen reads it. */
  const signIn = useCallback((user: CurrentUser, demo: boolean) => {
    setStorageScope(demo ? null : user.id, user.isOwner);
    if (!demo) writeJson(LAST_USER, user);
    setState({ status: 'signed-in', user, demo });
  }, []);

  const signOut = useCallback(() => {
    if (isDemo()) leaveDemo();
    setStorageScope(null);
    setState({ status: 'signed-out' });
  }, []);

  const refresh = useCallback(async () => {
    try {
      signIn(await api.me(), isDemo());
    } catch (error) {
      // Only a clear "not signed in" shows the login screen. Offline or server restarting:
      // keep the app usable as the last user; the next request tells if the session is gone.
      const last = readJson<CurrentUser | null>(LAST_USER, null);
      if (error instanceof ApiError && error.status === 401) signOut();
      else if (last) signIn(last, false);
      else signOut();
    }
  }, [signIn, signOut]);

  useEffect(() => { void refresh(); }, [refresh]);

  // Any call answered "not signed in" (expired session, password changed): back to login.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED, signOut);
    return () => window.removeEventListener(SESSION_EXPIRED, signOut);
  }, [signOut]);

  const value = useMemo<AuthContextValue>(() => ({
    state,
    login: async (username, password) => {
      await api.login(username, password);
      await refresh();
    },
    signup: async (code, username, password) => {
      await api.signup(code, username, password);
      await refresh();
    },
    logout: async () => {
      await api.logout();
      // Signing out on purpose: do not reopen as this user offline, and do not leave their
      // programs readable on a shared phone. Unsent workouts stay, to be sent at next login.
      if (!isDemo()) {
        writeJson(LAST_USER, null);
        writeJson('spotter.programs', null);
      }
      signOut();
    },
    setGym: async gym => {
      const user = await api.setGym(gym);
      signIn(user, isDemo());
    },
    unlinkGoogle: async () => {
      signIn(await api.unlinkGoogle(), isDemo());
    },
    forget: () => {
      // The account is gone: remove everything this phone kept for it.
      clearScope();
      writeJson(LAST_USER, null);
      signOut();
    },
    startDemo: () => {
      enterDemo();
      signIn(DEMO_USER, true);
    },
  }), [state, refresh, signIn, signOut]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth must be used within <AuthProvider>.');
  return context;
}
