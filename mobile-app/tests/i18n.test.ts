import { expect, test } from '@jest/globals';

import { LANGUAGES, translations } from '@/i18n';

type Tree = { [key: string]: unknown };

function keys(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    value && typeof value === 'object' ? keys(value as Tree, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
}

function texts(tree: Tree): string[] {
  return Object.values(tree).flatMap((value) => {
    if (typeof value === 'string') return [value];
    if (typeof value === 'function') return [String(value(2, 1, (n: number) => String(n)))];
    if (value && typeof value === 'object') return texts(value as Tree);
    return [];
  });
}

const englishKeys = keys(translations.en as unknown as Tree).sort();

test.each(LANGUAGES.filter((l) => l !== 'en'))('%s has exactly the same keys as English', (language) => {
  expect(keys(translations[language] as unknown as Tree).sort()).toEqual(englishKeys);
});

test.each([...LANGUAGES])('%s has no em dash in any text', (language) => {
  const withDash = texts(translations[language] as unknown as Tree).filter((s) => s.includes('—'));
  expect(withDash).toEqual([]);
});
