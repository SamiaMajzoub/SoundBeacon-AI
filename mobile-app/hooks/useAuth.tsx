import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { authService, type AuthSession, type SignUpResult } from '@/services/auth';

type AuthContextValue = {
  status: 'loading' | 'signedIn' | 'signedOut';
  session: AuthSession | null;
  signIn: (email: string, password: string, remember: boolean) => Promise<void>;
  signUp: (email: string, password: string, remember: boolean) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authService
      .getSession()
      .then((saved) => active && setSession(saved))
      .catch(() => active && setSession(null))
      .finally(() => active && setLoading(false));

    const unsubscribe = authService.onSessionChange((next) => setSession(next));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value: AuthContextValue = {
    status: loading ? 'loading' : session ? 'signedIn' : 'signedOut',
    session,
    signIn: (email, password, remember) => authService.signIn(email, password, remember),
    signUp: (email, password, remember) => authService.signUp(email, password, remember),
    signOut: async () => {
      await authService.signOut();
      setSession(null); // log out locally even if the network call failed
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
