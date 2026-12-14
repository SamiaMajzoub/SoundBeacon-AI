import AsyncStorage from '@react-native-async-storage/async-storage';

import type { AuthService, AuthSession } from '@/services/authTypes';

const STORAGE_KEY = 'soundbeacon.mockSession';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createMockAuth(): AuthService {
  let current: AuthSession | null = null;
  const listeners = new Set<(session: AuthSession | null) => void>();
  const notify = () => listeners.forEach((listener) => listener(current));

  async function start(email: string, remember: boolean) {
    await wait(600);
    current = {
      user: { id: `mock-${email.toLowerCase()}`, email },
      accessToken: 'mock-access-token',
    };
    if (remember) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    else await AsyncStorage.removeItem(STORAGE_KEY);
    notify();
  }

  return {
    kind: 'mock',

    async getSession() {
      if (current) return current;
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      current = raw ? (JSON.parse(raw) as AuthSession) : null;
      return current;
    },

    async signIn(email, _password, remember) {
      await start(email, remember);
    },

    async signUp(email, _password, remember) {
      await start(email, remember);
      return { needsEmailConfirmation: false };
    },

    async signOut() {
      current = null;
      await AsyncStorage.removeItem(STORAGE_KEY);
      notify();
    },

    async refreshSession() {
      return current;
    },

    onSessionChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
