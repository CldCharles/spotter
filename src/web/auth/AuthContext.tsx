import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, SESSION_EXPIRED } from '../lib/api';

// Who is signed in. The session itself lives in an HttpOnly cookie that JavaScript cannot
// read: the app only asks the server "who am I?" and remembers the answer.

type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; username: string };

interface AuthContextValue {
  state: AuthState;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    try {
      const { username } = await api.me();
      setState({ status: 'signed-in', username });
    } catch (error) {
      // Only a clear "not signed in" shows the login screen. Offline or server restarting:
      // keep the app usable, the next request will tell if the session is really gone.
      if (error instanceof ApiError && error.status === 401) setState({ status: 'signed-out' });
      else setState({ status: 'signed-in', username: '' });
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  // Any call answered "not signed in" (expired session, password changed): back to login.
  useEffect(() => {
    const signOut = () => setState({ status: 'signed-out' });
    window.addEventListener(SESSION_EXPIRED, signOut);
    return () => window.removeEventListener(SESSION_EXPIRED, signOut);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    state,
    login: async (username, password) => {
      await api.login(username, password);
      await refresh();
    },
    logout: async () => {
      await api.logout();
      setState({ status: 'signed-out' });
    },
  }), [state, refresh]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans <AuthProvider>.');
  return context;
}
