import { expect, test } from '@jest/globals';

import type { Priority } from '@/config/theme';
import type { Detection } from '@/services/api';
import { dayStripMarks, groupByDay, historySummary, mergeRepeats } from '@/services/historyView';

// Local times, so "today" and "midnight" follow the test machine's time zone like the app does.
const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 1, 12, 0);

const detection = (id: string, label: string, ms: number): Detection => ({
  id,
  label,
  confidence: 0.9,
  priority: 'important',
  createdAt: new Date(ms).toISOString(),
  isCorrect: null,
  correctLabel: null,
});

const items = [
  detection('a', 'fire_alarm', at(2026, 12, 1, 11, 30)),
  detection('b', 'doorbell', at(2026, 12, 1, 9, 0)),
  detection('c', 'doorbell', at(2026, 12, 1, 6, 0)),
  detection('d', 'siren', at(2026, 11, 30, 22, 0)),
  detection('e', 'baby_crying', at(2026, 11, 28, 8, 0)),
];
const priorityOf = (label: string): Priority =>
  label === 'fire_alarm' || label === 'siren' ? 'urgent' : 'important';

test('summary counts only today and the urgent ones among them', () => {
  expect(historySummary(items, NOW, priorityOf)).toEqual({ today: 3, urgentToday: 1 });
});

test('day strip places each of today\'s sounds between midnight and now', () => {
  const marks = dayStripMarks(items, NOW, priorityOf);
  expect(marks).toHaveLength(3);
  expect(marks.find((m) => m.priority === 'urgent')?.fraction).toBeCloseTo(11.5 / 12);
  expect(marks.map((m) => m.fraction)).toContainEqual(0.5);
});

test('groups by today, yesterday, then dates, newest first', () => {
  const groups = groupByDay(items, NOW);
  expect(groups.map((g) => g.key)).toEqual(['today', 'yesterday', '2026-11-28']);
  expect(groups[0].items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
});

test('an empty history has no marks and no groups', () => {
  expect(dayStripMarks([], NOW, priorityOf)).toEqual([]);
  expect(groupByDay([], NOW)).toEqual([]);
  expect(historySummary([], NOW, priorityOf)).toEqual({ today: 0, urgentToday: 0 });
});

const sec = (n: number) => at(2026, 12, 1, 11, 0) + n * 1000;

test('one long sound saved as several clips shows as one entry, from when it started', () => {
  const merged = mergeRepeats([
    { ...detection('s3', 'siren', sec(6.2)), confidence: 0.8 },
    { ...detection('s2', 'siren', sec(3.1)), confidence: 0.97 },
    { ...detection('s1', 'siren', sec(0)), confidence: 0.7 },
  ]);
  expect(merged).toHaveLength(1);
  expect(merged[0].id).toBe('s1');
  expect(merged[0].createdAt).toBe(new Date(sec(0)).toISOString());
  expect(merged[0].confidence).toBe(0.97);
});

test('a different sound or a long pause starts a new entry', () => {
  const merged = mergeRepeats([
    detection('s3', 'siren', sec(40)),
    detection('d1', 'doorbell', sec(6)),
    detection('s2', 'siren', sec(3)),
    detection('s1', 'siren', sec(0)),
  ]);
  expect(merged.map((d) => d.id)).toEqual(['s3', 'd1', 's1']);
});
