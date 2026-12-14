// The mic keeps running while alerts play, so clips recorded meanwhile are ignored
// (otherwise the app would detect its own alarm).
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

import type { Priority } from '@/config/theme';
import type { Language } from '@/i18n';
import { ensureAlertAudioMode } from '@/services/audioSession';

type TonePriority = Exclude<Priority, 'none'>;

const TONES: Record<TonePriority, { source: number; ms: number }> = {
  urgent: { source: require('@/assets/sounds/urgent.wav'), ms: 1600 },
  important: { source: require('@/assets/sounds/important.wav'), ms: 1100 },
  info: { source: require('@/assets/sounds/info.wav'), ms: 500 },
};

const SPEECH_LANGUAGE: Record<Language, string> = {
  en: 'en-US',
  ar: 'ar-SA',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
};

const ECHO_TAIL_MS = 600;
const SPEECH_TIMEOUT_MS = 6000;

const players: Partial<Record<TonePriority, AudioPlayer>> = {};
let busyFrom = 0;
let busyUntil = 0;
let session = 0;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function player(priority: TonePriority): AudioPlayer {
  players[priority] ??= createAudioPlayer(TONES[priority].source);
  return players[priority]!;
}

async function playTone(priority: TonePriority) {
  const p = player(priority);
  p.volume = 1;
  await p.seekTo(0);
  p.play();
  await wait(TONES[priority].ms);
}

function speak(text: string, language: Language): Promise<void> {
  return new Promise((resolve) => {
    const done = () => resolve();
    Speech.speak(text, {
      language: SPEECH_LANGUAGE[language],
      rate: 0.9, // a little slower is easier to understand
      volume: 1,
      onDone: done,
      onStopped: done,
      onError: done,
    });
    setTimeout(done, SPEECH_TIMEOUT_MS);
  });
}

export async function playAlertAudio(options: {
  priority: Priority;
  label: string;
  language: Language;
  tone: boolean;
  voice: boolean;
}): Promise<void> {
  if (options.priority === 'none' || (!options.tone && !options.voice)) return;
  await ensureAlertAudioMode().catch(() => {});
  stopAlertAudio();
  const mine = ++session;
  busyFrom = Date.now();
  busyUntil = Number.POSITIVE_INFINITY;
  try {
    if (options.tone) await playTone(options.priority);
    if (options.voice && mine === session) await speak(options.label, options.language);
  } finally {
    if (mine === session) busyUntil = Date.now();
  }
}

export function stopAlertAudio(): void {
  session++;
  Object.values(players).forEach((p) => p?.pause());
  void Speech.stop().catch(() => {});
  if (busyUntil === Number.POSITIVE_INFINITY) busyUntil = Date.now();
}

export function overlapsAlertAudio(start: number, end: number): boolean {
  return end >= busyFrom && start <= busyUntil + ECHO_TAIL_MS;
}
