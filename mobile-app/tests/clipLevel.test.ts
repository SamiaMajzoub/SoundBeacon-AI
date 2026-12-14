import { describe, expect, it } from '@jest/globals';

import { clipAction, QUIET_CLIP_DB, samplesDb } from '@/services/clipLevel';

describe('clip level', () => {
  it('skips a near-silent clip (this one came back as a wrong doorbell alert)', () => {
    expect(clipAction(-52.6)).toBe('skip');
  });

  it('sends a clip with a clear sound (a siren the model got right)', () => {
    expect(clipAction(-32.9)).toBe('send');
  });

  it('restarts the microphone when no audio arrived during the clip', () => {
    expect(clipAction(null)).toBe('restartMic');
  });

  it('never sends an empty recording (only the 44-byte WAV header was written)', () => {
    expect(clipAction(-30, 44)).toBe('restartMic');
    expect(clipAction(-30, 98824)).toBe('send');
  });

  it('measures loudness in dBFS', () => {
    expect(samplesDb(new Int16Array([32767, -32767, 32767, -32767]))).toBeCloseTo(0, 1);
    expect(samplesDb(new Int16Array([328, -328, 328, -328]))).toBeCloseTo(-40, 0);
    expect(samplesDb(new Int16Array(160))).toBeLessThan(QUIET_CLIP_DB);
  });
});
