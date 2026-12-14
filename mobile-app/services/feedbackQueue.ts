import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Feedback } from '@/services/api';

const STORAGE_KEY = 'soundbeacon.pendingFeedback';

export type PendingFeedback = { detectionId: string; feedback: Feedback };

let flushing = false;

export async function readPendingFeedback(): Promise<PendingFeedback[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingFeedback[]) : [];
  } catch {
    return [];
  }
}

async function write(items: PendingFeedback[]) {
  if (items.length) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  else await AsyncStorage.removeItem(STORAGE_KEY);
}

export async function queueFeedback(detectionId: string, feedback: Feedback): Promise<void> {
  const items = (await readPendingFeedback()).filter((i) => i.detectionId !== detectionId);
  items.push({ detectionId, feedback });
  await write(items);
}

export async function flushFeedbackQueue(
  sendOne: (item: PendingFeedback) => Promise<void>,
  isRetryable: (error: unknown) => boolean,
): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    const items = await readPendingFeedback();
    if (!items.length) return;
    const remaining: PendingFeedback[] = [];
    for (const item of items) {
      try {
        await sendOne(item);
      } catch (error) {
        if (isRetryable(error)) remaining.push(item);
      }
    }
    // keep answers given during the flush (the newer answer wins)
    const latest = await readPendingFeedback();
    const sent = new Map(items.map((i) => [i.detectionId, JSON.stringify(i.feedback)]));
    const result = new Map(remaining.map((i) => [i.detectionId, i]));
    for (const item of latest) {
      if (sent.get(item.detectionId) !== JSON.stringify(item.feedback))
        result.set(item.detectionId, item);
    }
    await write([...result.values()]);
  } finally {
    flushing = false;
  }
}
