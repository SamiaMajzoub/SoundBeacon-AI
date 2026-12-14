import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocales } from 'expo-localization';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import {
  isLanguage,
  isRTL,
  pickDeviceLanguage,
  translations,
  type Language,
  type Translations,
} from '@/i18n';

const STORAGE_KEY = 'soundbeacon.language';

type I18nContextValue = {
  language: Language;
  t: Translations;
  direction: 'ltr' | 'rtl';
  ready: boolean;
  setLanguage: (language: Language | null) => Promise<void>;
  deviceLanguage: Language;
  followsDevice: boolean;
};

const I18nContext = createContext<I18nContextValue | null>(null);

// RTL is applied in the root layout from `direction`, not I18nManager
// (Expo Go resets I18nManager overrides).
export function I18nProvider({ children }: { children: ReactNode }) {
  const locales = useLocales();
  // undefined = still loading, null = no saved choice (follow the phone)
  const [saved, setSaved] = useState<Language | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => setSaved(isLanguage(value) ? value : null))
      .catch(() => setSaved(null));
  }, []);

  const deviceLanguage = pickDeviceLanguage(locales);
  const language = saved ?? deviceLanguage;

  async function setLanguage(next: Language | null) {
    setSaved(next);
    if (next) await AsyncStorage.setItem(STORAGE_KEY, next);
    else await AsyncStorage.removeItem(STORAGE_KEY);
  }

  const value: I18nContextValue = {
    language,
    t: translations[language],
    direction: isRTL(language) ? 'rtl' : 'ltr',
    ready: saved !== undefined,
    setLanguage,
    deviceLanguage,
    followsDevice: !saved,
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside <I18nProvider>');
  return context;
}
