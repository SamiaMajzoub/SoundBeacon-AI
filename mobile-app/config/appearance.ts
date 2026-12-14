import type { Appearance } from 'react-native';

type ColorSchemeOverride = Parameters<typeof Appearance.setColorScheme>[0];

export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export function toColorSchemeOverride(choice: ThemeChoice): ColorSchemeOverride {
  return choice === 'system' ? 'unspecified' : choice;
}
