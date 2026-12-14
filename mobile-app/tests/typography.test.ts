import { expect, test } from '@jest/globals';
import { fontFamilyFor } from '@/config/typography';

test('Latin languages use Atkinson Hyperlegible Next by weight', () => {
  expect(fontFamilyFor('heavy', 'en')).toBe('AtkinsonHyperlegibleNext_800ExtraBold');
  expect(fontFamilyFor('bold', 'de')).toBe('AtkinsonHyperlegibleNext_700Bold');
  expect(fontFamilyFor('regular', 'fr')).toBe('AtkinsonHyperlegibleNext_400Regular');
});

test('Arabic falls back to the system font', () => {
  expect(fontFamilyFor('bold', 'ar')).toBeUndefined();
});
