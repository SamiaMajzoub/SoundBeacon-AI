import {
  BACKGROUND_CLASS,
  getSoundClass,
  SAME_SOUND_COOLDOWN_MS,
  type KnownSoundClass,
  type SoundClassKey,
} from '@/config/soundClasses';
import type { Priority } from '@/config/theme';
import type { AlertPriority, Settings } from '@/hooks/useSettings';

export function effectivePriority(settings: Pick<Settings, 'soundPriority'>, sound: KnownSoundClass): Priority {
  if (sound.priority === 'none') return 'none';
  return settings.soundPriority[sound.key as keyof Settings['soundPriority']] ?? sound.priority;
}

export function isValidPhone(phone: string): boolean {
  if (!/^[\d\s+\-()]+$/.test(phone)) return false;
  return (phone.match(/\d/g) ?? []).length >= 6;
}

export type AlertDecision =
  | { action: 'ignore' }
  | { action: 'alert'; priority: AlertPriority; sound: KnownSoundClass };

export function decideAlert(input: {
  label: string;
  confidence: number;
  settings: Settings;
  nowMs: number;
  lastAlertAtMs: number | undefined;
}): AlertDecision {
  const sound = getSoundClass(input.label);
  if (!sound || sound.key === BACKGROUND_CLASS) return { action: 'ignore' };
  if (input.settings.enabledSounds[sound.key as SoundClassKey] === false) return { action: 'ignore' };
  if (input.confidence < input.settings.threshold) return { action: 'ignore' };
  if (input.nowMs - (input.lastAlertAtMs ?? -Infinity) < SAME_SOUND_COOLDOWN_MS) return { action: 'ignore' };
  const priority = effectivePriority(input.settings, sound);
  if (priority === 'none') return { action: 'ignore' };
  return { action: 'alert', priority, sound };
}
