import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, SESSION_EXPIRED } from '../lib/api';
import { enterDemo, isDemo, leaveDemo } from '../demo/demoMode';

// Who is signed in. The session itself lives in an HttpOnly cookie that JavaScript cannot
// read: the app only asks the server "who am I?" and remembers the answer.
// A guest can also try the app in demo mode, with fictional data that never leaves the browser.

type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; username: string; demo: boolean };

interface AuthContextValue {
  state: AuthState;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  startDemo: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    try {
      const { username } = await api.me();
      setState({ status: 'signed-in', username, demo: isDemo() });
    } catch (error) {
      // Only a clear "not signed in" shows the login screen. Offline or server restarting:
      // keep the app usable, the next request will tell if the session is really gone.
      if (error instanceof ApiError && error.status === 401) setState({ status: 'signed-out' });
      else setState({ status: 'signed-in', username: '', demo: false });
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  // Any call answered "not signed in" (expired session, password changed): back to login.
  useEffect(() => {
    const signOut = () => {
      if (isDemo()) leaveDemo();
      setState({ status: 'signed-out' });
    };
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
      if (isDemo()) leaveDemo();
      setState({ status: 'signed-out' });
    },
    startDemo: () => {
      enterDemo();
      setState({ status: 'signed-in', username: 'Invité', demo: true });
    },
  }), [state, refresh]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans <AuthProvider>.');
  return context;
}
