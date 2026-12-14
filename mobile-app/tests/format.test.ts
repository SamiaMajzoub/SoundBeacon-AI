import { expect, test } from '@jest/globals';

import { en } from '@/i18n/en';
import { formatAgo, formatDateTime } from '@/i18n/format';

const now = Date.now();
const ago = (ms: number) => new Date(now - ms).toISOString();

test('under a minute is "Just now"', () => {
  expect(formatAgo(ago(30_000), now, en, 'en')).toBe('Just now');
});

test('minutes and hours are rounded down', () => {
  expect(formatAgo(ago(125_000), now, en, 'en')).toBe('2 min ago');
  expect(formatAgo(ago(3.2 * 3_600_000), now, en, 'en')).toBe('3 h ago');
});

test('a day or more shows the date', () => {
  const iso = ago(30 * 3_600_000);
  expect(formatAgo(iso, now, en, 'en')).toBe(formatDateTime(iso, 'en'));
});
