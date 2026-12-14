import { describe, expect, it } from '@jest/globals';

import {
  HISTORY_MAX_PAGES,
  HISTORY_PAGE_SIZE,
  collectHistory,
  feedbackPath,
  historyPath,
  isFeedbackEndpointMissing,
  toDetection,
  type HistoryItem,
  type MeResponse,
} from '@/services/historyResponse';

const item = (over: Partial<HistoryItem> = {}): HistoryItem => ({
  id: 'p1',
  created_at: '2026-12-14T10:00:05Z',
  client_recorded_at: null,
  label: 'siren',
  confidence: 0.93,
  detected: true,
  should_alert: false,
  model_version: 'yamnet-cost-sensitive-v1',
  ...over,
});

const page = (items: HistoryItem[], hasMore: boolean): MeResponse => ({
  user: { id: 'u1' },
  history: items,
  limit: HISTORY_PAGE_SIZE,
  offset: 0,
  has_more: hasMore,
});

describe('toDetection', () => {
  it('maps a saved prediction to a history entry', () => {
    const d = toDetection(item());
    expect(d).toEqual({
      id: 'p1',
      label: 'siren',
      confidence: 0.93,
      priority: 'urgent',
      createdAt: '2026-12-14T10:00:05Z',
      isCorrect: null,
      correctLabel: null,
    });
  });

  it('uses the time the phone recorded the sound when the backend has it', () => {
    expect(toDetection(item({ client_recorded_at: '2026-12-14T10:00:01Z' }))?.createdAt).toBe(
      '2026-12-14T10:00:01Z',
    );
  });

  it('keeps the feedback once the backend returns it', () => {
    const d = toDetection(item({ is_correct: false, correct_label: 'fire_alarm' }));
    expect(d?.isCorrect).toBe(false);
    expect(d?.correctLabel).toBe('fire_alarm');
  });

  it('skips rows without a label', () => {
    expect(toDetection(item({ label: null }))).toBeNull();
  });
});

describe('collectHistory', () => {
  it('reads pages until the backend says there are no more', async () => {
    const offsets: number[] = [];
    const result = await collectHistory(async (offset) => {
      offsets.push(offset);
      return offset === 0
        ? page([item({ id: 'a' }), item({ id: 'b', label: null })], true)
        : page([item({ id: 'c', label: 'doorbell' })], false);
    });
    expect(offsets).toEqual([0, HISTORY_PAGE_SIZE]);
    expect(result.map((d) => d.id)).toEqual(['a', 'c']);
  });

  it('stops after the page limit so a long listening session stays fast', async () => {
    let calls = 0;
    await collectHistory(async () => {
      calls += 1;
      return page([item({ id: `x${calls}` })], true);
    });
    expect(calls).toBe(HISTORY_MAX_PAGES);
  });
});

describe('paths', () => {
  it('asks the backend for one page of the user history', () => {
    expect(historyPath(200)).toBe(`/api/v1/auth/me?limit=${HISTORY_PAGE_SIZE}&offset=200`);
  });

  it('sends feedback for one prediction', () => {
    expect(feedbackPath('a b')).toBe('/api/v1/predictions/a%20b/feedback');
  });
});

describe('isFeedbackEndpointMissing', () => {
  it('treats 404 and 405 as "not available on the backend yet"', () => {
    expect(isFeedbackEndpointMissing(404)).toBe(true);
    expect(isFeedbackEndpointMissing(405)).toBe(true);
  });

  it('does not hide other errors', () => {
    expect(isFeedbackEndpointMissing(400)).toBe(false);
    expect(isFeedbackEndpointMissing(422)).toBe(false);
  });
});
