// Keys must match the model's labels, in the model's label order (tests/soundClasses.test.ts).
import type { IconName } from '@/components/icons/paths';
import type { Priority } from '@/config/theme';

export type SoundClass = {
  key: string;
  priority: Priority;
  icon: IconName;
  vibration: readonly number[];
};

export const SOUND_CLASSES = [
  // urgent
  { key: 'siren', priority: 'urgent', icon: 'siren', vibration: [800, 200, 800, 200, 800] },
  { key: 'fire_alarm', priority: 'urgent', icon: 'fireAlarm', vibration: [250, 100, 250, 100, 250, 100, 250] },
  { key: 'glass_breaking', priority: 'urgent', icon: 'glassBreaking', vibration: [900, 150, 120, 80, 120, 80, 120] },
  // important
  { key: 'baby_crying', priority: 'important', icon: 'babyCrying', vibration: [400, 250, 400] },
  { key: 'door_knock', priority: 'important', icon: 'doorKnock', vibration: [120, 120, 120, 120, 120] },
  { key: 'doorbell', priority: 'important', icon: 'doorbell', vibration: [200, 300, 600] },
  // never alerts
  { key: 'background', priority: 'none', icon: 'ear', vibration: [] },
] as const satisfies readonly SoundClass[];

export type SoundClassKey = (typeof SOUND_CLASSES)[number]['key'];
export type KnownSoundClass = (typeof SOUND_CLASSES)[number];

export const BACKGROUND_CLASS: SoundClassKey = 'background';

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.6;

export const SAME_SOUND_COOLDOWN_MS = 5000;

export const PRIORITY_RANK: Record<Priority, number> = { none: 0, info: 1, important: 2, urgent: 3 };

export const ALERTABLE_CLASSES: readonly KnownSoundClass[] = SOUND_CLASSES.filter(
  (c) => c.key !== BACKGROUND_CLASS,
);

export function getSoundClass(key: string): KnownSoundClass | undefined {
  return SOUND_CLASSES.find((c) => c.key === key);
}
