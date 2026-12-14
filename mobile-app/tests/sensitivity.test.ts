import { expect, test } from '@jest/globals';

import { nearestSensitivity, SENSITIVITY_LEVELS } from '@/config/sensitivity';

const thresholdOf = (key: string) => SENSITIVITY_LEVELS.find((level) => level.key === key)?.threshold;

test('More alerts starts at 0.55 so a faint hiss is not called a fire alarm', () => {
  expect(thresholdOf('more')).toBe(0.55);
  expect(thresholdOf('balanced')).toBe(0.6);
  expect(thresholdOf('fewer')).toBe(0.8);
});

test('a threshold saved by an older version snaps to the nearest level', () => {
  expect(nearestSensitivity(0.5)).toBe(0.55);
  expect(nearestSensitivity(0.6)).toBe(0.6);
  expect(nearestSensitivity(0.75)).toBe(0.8);
});

test('a missing or broken saved threshold falls back to Balanced', () => {
  expect(nearestSensitivity(undefined)).toBe(0.6);
  expect(nearestSensitivity(Number.NaN)).toBe(0.6);
});
