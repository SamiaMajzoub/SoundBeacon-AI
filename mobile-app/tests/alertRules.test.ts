import { expect, test } from '@jest/globals';

import { getSoundClass, type KnownSoundClass } from '@/config/soundClasses';
import { effectivePriority, isValidPhone } from '@/services/alertRules';

const babyCrying = getSoundClass('baby_crying') as KnownSoundClass;
const doorbell = getSoundClass('doorbell') as KnownSoundClass;

test('a sound keeps its own priority unless the user changed it', () => {
  expect(effectivePriority({ soundPriority: {} }, babyCrying)).toBe('important');
  expect(effectivePriority({ soundPriority: { baby_crying: 'urgent' } }, babyCrying)).toBe('urgent');
  expect(effectivePriority({ soundPriority: { baby_crying: 'urgent' } }, doorbell)).toBe('important');
  expect(effectivePriority({ soundPriority: { doorbell: 'info' } }, doorbell)).toBe('info');
});

test('phone numbers need at least 6 digits and only phone characters', () => {
  expect(isValidPhone('+961 3 123 456')).toBe(true);
  expect(isValidPhone('(06) 555-0199')).toBe(true);
  expect(isValidPhone('12345')).toBe(false);
  expect(isValidPhone('abc123456')).toBe(false);
  expect(isValidPhone('')).toBe(false);
});
