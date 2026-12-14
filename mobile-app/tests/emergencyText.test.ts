import { expect, test } from '@jest/globals';

import { translations } from '@/i18n';
import { en } from '@/i18n/en';
import { buildEmergencyMessage, mapsUrl } from '@/services/emergencyText';

test('the message names the sound and the time', () => {
  expect(buildEmergencyMessage({ sound: 'Fire alarm', time: '2:04 PM' }, en)).toBe(
    'SoundBeacon: Fire alarm heard at home at 2:04 PM.',
  );
});

test('a map link is added on a new line when location is included', () => {
  const url = mapsUrl(33.8938, 35.5018);
  expect(url).toBe('https://maps.google.com/?q=33.89380,35.50180');
  expect(buildEmergencyMessage({ sound: 'Siren', time: '2:04 PM', mapsUrl: url }, en)).toBe(
    'SoundBeacon: Siren heard at home at 2:04 PM.\nLocation: https://maps.google.com/?q=33.89380,35.50180',
  );
});

test('no language uses an em dash in the message', () => {
  for (const t of Object.values(translations)) {
    const text = buildEmergencyMessage({ sound: 'X', time: '1:00', mapsUrl: 'https://maps.google.com/?q=1,2' }, t);
    expect(text).not.toContain('—');
  }
});
