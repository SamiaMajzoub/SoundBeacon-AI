import { getSoundClass } from '@/config/soundClasses';
import type { Detection } from '@/services/api';

// The backend saves every clip and returns the user's history from GET /api/v1/auth/me,
// newest first, at most 100 rows per page.
export const HISTORY_PAGE_SIZE = 100;
// Most saved clips are background noise, so read a few pages to reach older alerts.
export const HISTORY_MAX_PAGES = 5;

export type HistoryItem = {
  id: string;
  created_at: string;
  client_recorded_at?: string | null;
  label: string | null;
  confidence: number;
  detected?: boolean;
  should_alert?: boolean;
  model_version?: string;
  // Only sent once the backend stores feedback.
  is_correct?: boolean | null;
  correct_label?: string | null;
};

export type MeResponse = {
  user: unknown;
  history: HistoryItem[];
  limit: number;
  offset: number;
  has_more: boolean;
};

export function historyPath(offset: number): string {
  return `/api/v1/auth/me?limit=${HISTORY_PAGE_SIZE}&offset=${offset}`;
}

export function feedbackPath(predictionId: string): string {
  return `/api/v1/predictions/${encodeURIComponent(predictionId)}/feedback`;
}

// Until the backend has the feedback endpoint, the answer stays on the phone and is sent later.
export function isFeedbackEndpointMissing(status: number): boolean {
  return status === 404 || status === 405;
}

export function toDetection(item: HistoryItem): Detection | null {
  if (!item.label) return null;
  return {
    id: item.id,
    label: item.label,
    confidence: item.confidence,
    priority: getSoundClass(item.label)?.priority ?? 'none',
    createdAt: item.client_recorded_at ?? item.created_at,
    isCorrect: item.is_correct ?? null,
    correctLabel: item.correct_label ?? null,
  };
}

export async function collectHistory(
  getPage: (offset: number) => Promise<MeResponse>,
): Promise<Detection[]> {
  const detections: Detection[] = [];
  for (let pageIndex = 0; pageIndex < HISTORY_MAX_PAGES; pageIndex++) {
    const page = await getPage(pageIndex * HISTORY_PAGE_SIZE);
    for (const item of page.history) {
      const detection = toDetection(item);
      if (detection) detections.push(detection);
    }
    if (!page.has_more) break;
  }
  return detections;
}
