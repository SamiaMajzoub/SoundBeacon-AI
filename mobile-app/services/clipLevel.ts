// The model invents sounds (glass breaking, knock, doorbell) for near-silent clips, so the app
// doesn't send them. Measured on an iPhone: a quiet room peaks at -51 to -72 dBFS, while real
// sirens and crying peak at -31 to -39 dBFS.
export const QUIET_CLIP_DB = -50;

export function samplesDb(samples: Int16Array): number {
  if (samples.length === 0) return -180;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = Math.sqrt(sum / samples.length) / 32768;
  return 20 * Math.log10(rms || 1e-9);
}

export type ClipAction = 'send' | 'skip' | 'restartMic';

// A WAV file with no audio is just its 44-byte header.
const WAV_HEADER_BYTES = 44;

// loudestDb: the loudest audio buffer heard while the clip was recorded, or null if none arrived.
// No buffers at all means iOS stopped the microphone (e.g. after an alert sound played).
// An empty file means the recording itself broke, so it is never sent to the backend.
export function clipAction(loudestDb: number | null, clipBytes?: number): ClipAction {
  if (loudestDb === null) return 'restartMic';
  if (clipBytes !== undefined && clipBytes <= WAV_HEADER_BYTES) return 'restartMic';
  return loudestDb >= QUIET_CLIP_DB ? 'send' : 'skip';
}
