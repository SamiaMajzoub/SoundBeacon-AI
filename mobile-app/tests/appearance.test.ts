import { expect, test } from '@jest/globals';

import { toColorSchemeOverride } from '@/config/appearance';

test('Light and Dark force that look; Same as phone follows the phone', () => {
  expect(toColorSchemeOverride('light')).toBe('light');
  expect(toColorSchemeOverride('dark')).toBe('dark');
  expect(toColorSchemeOverride('system')).toBe('unspecified');
});
