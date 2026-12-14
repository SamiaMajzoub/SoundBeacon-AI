import { expect, test } from '@jest/globals';

import { SOUND_CLASSES } from '@/config/soundClasses';

// must match the model's label_id order (0..6)
const MODEL_LABEL_ORDER = [
  'siren',
  'fire_alarm',
  'glass_breaking',
  'baby_crying',
  'door_knock',
  'doorbell',
  'background',
];

test('sound classes follow the model label order (label_id 0..6)', () => {
  expect(SOUND_CLASSES.map((c) => c.key)).toEqual(MODEL_LABEL_ORDER);
});
