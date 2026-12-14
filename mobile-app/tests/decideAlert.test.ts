import { expect, test } from '@jest/globals';

import type { Settings } from '@/hooks/useSettings';
import { decideAlert } from '@/services/alertRules';

const settings = (changes: Partial<Settings> = {}): Settings => ({
  onboardingComplete: true,
  hearingProfile: 'deaf',
  soundAlerts: false,
  voiceAlerts: false,
  vibration: true,
  threshold: 0.6,
  enabledSounds: {},
  soundPriority: {},
  emergencyContact: null,
  theme: 'system',
  ...changes,
});

const NOW = 1_000_000;
const decide = (label: string, overrides: Partial<Parameters<typeof decideAlert>[0]> = {}) =>
  decideAlert({ label, confidence: 0.9, settings: settings(), nowMs: NOW, lastAlertAtMs: undefined, ...overrides });

test('a confident sound alerts with its own priority', () => {
  expect(decide('doorbell')).toMatchObject({ action: 'alert', priority: 'important' });
});

test('a sound the user made urgent alerts as urgent', () => {
  const s = settings({ soundPriority: { baby_crying: 'urgent' } });
  expect(decide('baby_crying', { settings: s })).toMatchObject({ action: 'alert', priority: 'urgent' });
});

test('a sound the user made quiet alerts as info', () => {
  const s = settings({ soundPriority: { doorbell: 'info' } });
  expect(decide('doorbell', { settings: s })).toMatchObject({ action: 'alert', priority: 'info' });
});

test('below the sensitivity threshold is ignored', () => {
  expect(decide('doorbell', { confidence: 0.5 })).toEqual({ action: 'ignore' });
});

test('the same sound again within 5 seconds is ignored', () => {
  expect(decide('doorbell', { lastAlertAtMs: NOW - 3000 })).toEqual({ action: 'ignore' });
  expect(decide('doorbell', { lastAlertAtMs: NOW - 6000 })).toMatchObject({ action: 'alert' });
});

test('turned-off, background and unknown sounds are ignored', () => {
  expect(decide('doorbell', { settings: settings({ enabledSounds: { doorbell: false } }) })).toEqual({ action: 'ignore' });
  expect(decide('background')).toEqual({ action: 'ignore' });
  expect(decide('car_horn')).toEqual({ action: 'ignore' });
});
