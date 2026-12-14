export type AuthUser = { id: string; email: string };

export type AuthSession = {
  user: AuthUser;
  accessToken: string;
};

export type AuthErrorCode =
  | 'invalidCredentials'
  | 'emailTaken'
  | 'weakPassword'
  | 'emailNotConfirmed'
  | 'emailInvalid'
  | 'rateLimited'
  | 'network'
  | 'unknown';

export class AuthFailure extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'AuthFailure';
  }
}

export type SignUpResult = {
  needsEmailConfirmation: boolean;
};

export interface AuthService {
  readonly kind: 'supabase' | 'mock';
  getSession(): Promise<AuthSession | null>;
  signIn(email: string, password: string, remember: boolean): Promise<void>;
  signUp(email: string, password: string, remember: boolean): Promise<SignUpResult>;
  signOut(): Promise<void>;
  refreshSession(): Promise<AuthSession | null>;
  onSessionChange(listener: (session: AuthSession | null) => void): () => void;
}
