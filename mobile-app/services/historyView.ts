import type { Priority } from '@/config/theme';
import type { Detection } from '@/services/api';

type PriorityOf = (label: string) => Priority;

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayKey(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const timeOf = (item: Detection) => new Date(item.createdAt).getTime();

function todayItems(items: Detection[], nowMs: number): Detection[] {
  const midnight = startOfDay(nowMs);
  return items.filter((item) => timeOf(item) >= midnight && timeOf(item) <= nowMs);
}

export function historySummary(
  items: Detection[],
  nowMs: number,
  priorityOf: PriorityOf,
): { today: number; urgentToday: number } {
  const today = todayItems(items, nowMs);
  return { today: today.length, urgentToday: today.filter((i) => priorityOf(i.label) === 'urgent').length };
}

export function dayStripMarks(
  items: Detection[],
  nowMs: number,
  priorityOf: PriorityOf,
): { fraction: number; priority: Priority }[] {
  const midnight = startOfDay(nowMs);
  const span = Math.max(1, nowMs - midnight);
  return todayItems(items, nowMs).map((item) => ({
    fraction: (timeOf(item) - midnight) / span,
    priority: priorityOf(item.label),
  }));
}

export function groupByDay(
  items: Detection[],
  nowMs: number,
): { key: 'today' | 'yesterday' | string; items: Detection[] }[] {
  const today = dayKey(nowMs);
  const yesterday = dayKey(startOfDay(nowMs) - 1);
  const sorted = [...items].sort((a, b) => timeOf(b) - timeOf(a));
  const groups: { key: string; items: Detection[] }[] = [];
  for (const item of sorted) {
    const day = dayKey(timeOf(item));
    const key = day === today ? 'today' : day === yesterday ? 'yesterday' : day;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

// The backend saves every 3.1 s clip, so one long sound arrives as several rows in a row.
// Rows of the same sound less than this far apart are shown as one entry.
export const HISTORY_MERGE_GAP_MS = 10_000;

export function mergeRepeats(items: Detection[]): Detection[] {
  const oldestFirst = [...items].sort((a, b) => timeOf(a) - timeOf(b));
  const merged: { entry: Detection; lastMs: number }[] = [];
  for (const item of oldestFirst) {
    const last = merged[merged.length - 1];
    if (last && last.entry.label === item.label && timeOf(item) - last.lastMs <= HISTORY_MERGE_GAP_MS) {
      last.entry = { ...last.entry, confidence: Math.max(last.entry.confidence, item.confidence) };
      last.lastMs = timeOf(item);
    } else {
      merged.push({ entry: item, lastMs: timeOf(item) });
    }
  }
  return merged.map((m) => m.entry).reverse();
}
