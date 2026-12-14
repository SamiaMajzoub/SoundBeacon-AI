import { setAudioModeAsync } from 'expo-audio';

// expo-audio resets every option that isn't passed, so always send the whole mode.
// Setting only playsInSilentMode for an alert used to turn the microphone off mid-listening.
type Mode = { playsInSilentMode: true; allowsRecording: boolean };

let current: Mode | null = null;

// Alerts are safety sounds, so they always play even when the mute switch is on.
export async function setAudioMode({ recording }: { recording: boolean }): Promise<void> {
  current = { playsInSilentMode: true, allowsRecording: recording };
  await setAudioModeAsync(current);
}

// Before an alert plays: leaves the microphone as it is if the mode was already set.
export async function ensureAlertAudioMode(): Promise<void> {
  if (current) return;
  await setAudioMode({ recording: false });
}
