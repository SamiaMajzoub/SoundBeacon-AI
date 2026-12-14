import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

const REPEAT_GAP_MS = 700;
const IOS_BUZZ_MS = 400;

let timers: ReturnType<typeof setTimeout>[] = [];

// iOS can't change the buzz length, so the rhythm is timed here:
// long buzzes chain the system vibration, short ones are haptic taps
export function vibratePattern(pulses: readonly number[], repeat = 1): void {
  stopVibration();
  if (pulses.length === 0) return;

  if (Platform.OS === 'android') {
    const pattern: number[] = [];
    for (let r = 0; r < repeat; r++) pattern.push(r === 0 ? 0 : REPEAT_GAP_MS, ...pulses);
    Vibration.vibrate(pattern);
    return;
  }

  let at = 0;
  for (let r = 0; r < repeat; r++) {
    pulses.forEach((ms, index) => {
      const isBuzz = index % 2 === 0;
      if (isBuzz) {
        if (ms >= 300) {
          for (let offset = 0; offset < ms; offset += IOS_BUZZ_MS) {
            timers.push(setTimeout(() => Vibration.vibrate(), at + offset));
          }
        } else {
          timers.push(
            setTimeout(() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
            }, at),
          );
        }
      }
      at += ms;
    });
    at += REPEAT_GAP_MS;
  }
}

export function stopVibration(): void {
  timers.forEach(clearTimeout);
  timers = [];
  Vibration.cancel();
}
