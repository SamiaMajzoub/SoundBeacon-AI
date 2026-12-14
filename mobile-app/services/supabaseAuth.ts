import {
  isAuthError,
  isAuthRetryableFetchError,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';

import {
  AuthFailure,
  type AuthErrorCode,
  type AuthService,
  type AuthSession,
} from '@/services/authTypes';
import { setRememberSession } from '@/services/sessionStorage';

function toAuthSession(session: Session | null): AuthSession | null {
  if (!session) return null;
  return {
    user: { id: session.user.id, email: session.user.email ?? '' },
    accessToken: session.access_token,
  };
}

function toAuthFailure(error: unknown): AuthFailure {
  if (isAuthRetryableFetchError(error)) return new AuthFailure('network');
  if (isAuthError(error)) {
    const byCode: Record<string, AuthErrorCode> = {
      invalid_credentials: 'invalidCredentials',
      user_already_exists: 'emailTaken',
      email_exists: 'emailTaken',
      weak_password: 'weakPassword',
      email_not_confirmed: 'emailNotConfirmed',
      email_address_invalid: 'emailInvalid',
      validation_failed: 'emailInvalid',
      over_request_rate_limit: 'rateLimited',
      over_email_send_rate_limit: 'rateLimited',
    };
    const code = (error.code && byCode[error.code]) ?? 'unknown';
    return new AuthFailure(code, error.message);
  }
  // fetch() throws a TypeError ("Network request failed") when the phone is offline.
  if (error instanceof TypeError) return new AuthFailure('network', error.message);
  return new AuthFailure('unknown', String(error));
}

export function createSupabaseAuth(supabase: SupabaseClient): AuthService {
  return {
    kind: 'supabase',

    async getSession() {
      const { data } = await supabase.auth.getSession();
      return toAuthSession(data.session);
    },

    async signIn(email, password, remember) {
      setRememberSession(remember);
      try {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } catch (error) {
        throw toAuthFailure(error);
      }
    },

    async signUp(email, password, remember) {
      setRememberSession(remember);
      try {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        // With "Confirm email" on, Supabase creates the user but returns no session yet.
        return { needsEmailConfirmation: data.session === null };
      } catch (error) {
        throw toAuthFailure(error);
      }
    },

    async signOut() {
      // 'local' only ends this phone's session; errors are ignored, we log out locally anyway
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error && __DEV__) console.warn('[auth] signOut error', error.message);
    },

    async refreshSession() {
      const { data, error } = await supabase.auth.refreshSession();
      if (error) return null;
      return toAuthSession(data.session);
    },

    onSessionChange(listener) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        listener(toAuthSession(session));
      });
      return () => data.subscription.unsubscribe();
    },
  };
}
