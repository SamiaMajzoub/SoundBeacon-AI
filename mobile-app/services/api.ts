import { env } from '@/config/env';
import type { Priority } from '@/config/theme';
import { flushFeedbackQueue, queueFeedback, readPendingFeedback } from '@/services/feedbackQueue';
import { mockApi } from '@/services/mockApi';
import { realApi, shouldKeepFeedbackForLater } from '@/services/realApi';

export type Prediction = {
  id: string;
  label: string;
  confidence: number;
  priority: Priority;
  createdAt: string;
};

export type Detection = Prediction & {
  isCorrect: boolean | null;
  correctLabel: string | null;
};

export type Feedback = { isCorrect: boolean; correctLabel: string | null };

export interface PredictionApi {
  readonly kind: 'mock' | 'real';
  predict(clipUri: string): Promise<Prediction>;
  getDetections(): Promise<Detection[]>;
  sendFeedback(detectionId: string, feedback: Feedback): Promise<void>;
}

export const api: PredictionApi = env.useMock ? mockApi : realApi;

export async function submitFeedback(detectionId: string, feedback: Feedback): Promise<void> {
  if (api.kind === 'real' && detectionId.startsWith('sim-')) return;
  try {
    await api.sendFeedback(detectionId, feedback);
  } catch (error) {
    // Offline, server down or feedback not on the backend yet: keep the answer and send it later.
    if (shouldKeepFeedbackForLater(error)) return queueFeedback(detectionId, feedback);
    throw error;
  }
}

export function syncPendingFeedback(): Promise<void> {
  return flushFeedbackQueue(
    (item) => api.sendFeedback(item.detectionId, item.feedback),
    shouldKeepFeedbackForLater,
  );
}

export async function withPendingFeedback(detections: Detection[]): Promise<Detection[]> {
  const pending = await readPendingFeedback();
  if (!pending.length) return detections;
  const byId = new Map(pending.map((p) => [p.detectionId, p.feedback]));
  return detections.map((d) => {
    const fb = byId.get(d.id);
    return fb ? { ...d, isCorrect: fb.isCorrect, correctLabel: fb.correctLabel } : d;
  });
}
