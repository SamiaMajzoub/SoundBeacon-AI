import type { Locale } from 'expo-localization';

import { ar } from './ar';
import { de } from './de';
import { en, type Translations } from './en';
import { es } from './es';
import { fr } from './fr';

export type { Translations };

export const LANGUAGES = ['en', 'ar', 'fr', 'de', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

export const translations: Record<Language, Translations> = { en, ar, fr, de, es };

export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  ar: 'العربية',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
};

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

export function isRTL(language: Language): boolean {
  return language === 'ar';
}

export function pickDeviceLanguage(locales: readonly Locale[]): Language {
  for (const locale of locales) {
    if (isLanguage(locale.languageCode)) return locale.languageCode;
  }
  return 'en';
}
