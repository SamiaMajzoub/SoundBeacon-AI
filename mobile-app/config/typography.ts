import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_700Bold,
  AtkinsonHyperlegibleNext_800ExtraBold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';

import type { Language } from '@/i18n';

// Atkinson has no Arabic glyphs, so Arabic uses the system font.
export type FontWeightName = 'regular' | 'bold' | 'heavy';

const FAMILIES: Record<FontWeightName, string> = {
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
  heavy: 'AtkinsonHyperlegibleNext_800ExtraBold',
};

export const FONT_ASSETS = {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_700Bold,
  AtkinsonHyperlegibleNext_800ExtraBold,
};

export function fontFamilyFor(weight: FontWeightName, language: Language): string | undefined {
  return language === 'ar' ? undefined : FAMILIES[weight];
}

export const SYSTEM_WEIGHTS: Record<FontWeightName, '400' | '700' | '800'> = {
  regular: '400',
  bold: '700',
  heavy: '800',
};
