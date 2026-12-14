import { describe, expect, it } from '@jest/globals';

import { PREDICT_UPLOAD_FIELD, toPrediction } from '@/services/predictResponse';

const now = new Date('2026-12-08T10:00:00.000Z');

describe('toPrediction', () => {
  it('maps the backend response and fills what it leaves out', () => {
    const p = toPrediction({ label: 'fire_alarm', confidence: 0.91, model_version: 'yamnet-cost-sensitive-v1' }, now);
    expect(p.label).toBe('fire_alarm');
    expect(p.confidence).toBe(0.91);
    expect(p.priority).toBe('urgent');
    expect(p.createdAt).toBe('2026-12-08T10:00:00.000Z');
    expect(p.id).toMatch(/^clip-/);
  });

  it('gives every clip its own id', () => {
    const a = toPrediction({ label: 'doorbell', confidence: 0.7 }, now);
    const b = toPrediction({ label: 'doorbell', confidence: 0.7 }, now);
    expect(a.id).not.toBe(b.id);
  });

  it('keeps server values when they are sent', () => {
    const p = toPrediction(
      { label: 'doorbell', confidence: 0.7, prediction_id: 'abc', created_at: '2026-12-01T00:00:00Z' },
      now,
    );
    expect(p.id).toBe('abc');
    expect(p.createdAt).toBe('2026-12-01T00:00:00Z');
    expect(p.priority).toBe('important');
  });

  it('never alerts on background or an unknown label', () => {
    expect(toPrediction({ label: 'background', confidence: 0.99 }, now).priority).toBe('none');
    expect(toPrediction({ label: 'dog_bark', confidence: 0.99 }, now).priority).toBe('none');
  });

  it('uploads the clip in the field the backend reads', () => {
    expect(PREDICT_UPLOAD_FIELD).toBe('audio');
  });
});
