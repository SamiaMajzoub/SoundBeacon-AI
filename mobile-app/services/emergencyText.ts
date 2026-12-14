// The user always presses Send in Messages, the app never sends texts by itself.
import * as Location from 'expo-location';
import * as SMS from 'expo-sms';

import type { EmergencyContact } from '@/hooks/useSettings';
import type { Translations } from '@/i18n/en';

export function mapsUrl(lat: number, lon: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`;
}

export function buildEmergencyMessage(
  input: { sound: string; time: string; mapsUrl?: string },
  t: Translations,
): string {
  const text = t.emergency.message(input.sound, input.time);
  return input.mapsUrl ? `${text}\n${t.emergency.messageLocation(input.mapsUrl)}` : text;
}

export async function currentMapsUrl(timeoutMs = 3000): Promise<string | undefined> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted') return undefined;
    const last = await Location.getLastKnownPositionAsync();
    const position =
      last ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]));
    return position ? mapsUrl(position.coords.latitude, position.coords.longitude) : undefined;
  } catch {
    return undefined;
  }
}

export async function sendEmergencyText(
  contact: EmergencyContact,
  message: string,
): Promise<'opened' | 'unavailable'> {
  if (!(await SMS.isAvailableAsync())) return 'unavailable';
  await SMS.sendSMSAsync([contact.phone], message);
  return 'opened';
}
