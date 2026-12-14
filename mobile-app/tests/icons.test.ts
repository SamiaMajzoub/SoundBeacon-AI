import { expect, test } from '@jest/globals';

import { ICON_PATHS } from '@/components/icons/paths';
import { SOUND_CLASSES } from '@/config/soundClasses';

test('every icon has at least one path', () => {
  for (const [name, paths] of Object.entries(ICON_PATHS)) {
    expect({ name, count: paths.length }).toEqual({ name, count: expect.any(Number) });
    expect(paths.length).toBeGreaterThan(0);
  }
});

test('every sound uses an icon from the set', () => {
  for (const sound of SOUND_CLASSES) {
    expect(Object.keys(ICON_PATHS)).toContain(sound.icon);
  }
});

test('sounds no longer use emoji', () => {
  for (const sound of SOUND_CLASSES) {
    expect(sound).not.toHaveProperty('emoji');
  }
});
