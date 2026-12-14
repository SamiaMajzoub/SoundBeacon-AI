import { File } from 'expo-file-system';

import { env } from '@/config/env';
import type { Detection, Feedback, Prediction, PredictionApi } from '@/services/api';
import { authService } from '@/services/auth';
import {
  collectHistory,
  feedbackPath,
  historyPath,
  isFeedbackEndpointMissing,
  type MeResponse,
} from '@/services/historyResponse';
import { PREDICT_UPLOAD_FIELD, type PredictResponse, toPrediction } from '@/services/predictResponse';

const TIMEOUT_MS = 10_000;
// The backend checks the token and saves each clip in Supabase before answering, which
// takes several seconds over a tunnel. Up to 3 clips can be in flight (one every 3.1 s).
const PREDICT_TIMEOUT_MS = 9_000;
const RETRY_DELAYS_MS = [500, 1500];

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class NetworkError extends Error {
  constructor(
    message: string,
    public readonly timedOut = false,
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

export class ConfigError extends Error {}

export function isRetryableError(error: unknown): boolean {
  return error instanceof NetworkError || (error instanceof ApiError && error.status >= 500);
}

// Feedback that can't be saved yet (offline, server down, endpoint not added) is kept and sent later.
export function shouldKeepFeedbackForLater(error: unknown): boolean {
  return (
    isRetryableError(error) || (error instanceof ApiError && isFeedbackEndpointMissing(error.status))
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function send(
  path: string,
  init: RequestInit,
  token: string | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${env.apiUrl.replace(/\/+$/, '')}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch (error) {
    const timedOut = controller.signal.aborted;
    throw new NetworkError(timedOut ? `${path} timed out` : `${path}: ${String(error)}`, timedOut);
  } finally {
    clearTimeout(timeout);
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  if (!env.apiUrl) throw new ConfigError('EXPO_PUBLIC_API_URL is not set');
  const session = await authService.getSession();
  let response = await send(path, init, session?.accessToken, timeoutMs);
  if (response.status === 401) {
    const fresh = await authService.refreshSession();
    if (fresh) response = await send(path, init, fresh.accessToken, timeoutMs);
  }
  if (!response.ok) {
    // Keep the server's reason (e.g. {"code":"invalid_audio"}) so failures can be diagnosed.
    const reason = (await response.text().catch(() => '')).slice(0, 300);
    throw new ApiError(response.status, `${path} failed (${response.status})${reason ? `: ${reason}` : ''}`);
  }
  // Some endpoints (e.g. feedback) may answer 204 No Content.
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= RETRY_DELAYS_MS.length || !isRetryableError(error)) throw error;
      await wait(RETRY_DELAYS_MS[attempt]);
    }
  }
}

if (__DEV__ && !env.useMock && !env.apiUrl) {
  console.warn(
    '[api] EXPO_PUBLIC_USE_MOCK=false but EXPO_PUBLIC_API_URL is empty. Set it in .env.',
  );
}

export const realApi: PredictionApi = {
  kind: 'real',

  async predict(clipUri: string): Promise<Prediction> {
    const form = new FormData();
    // Expo's fetch doesn't take RN's { uri, name, type } objects, File works
    form.append(PREDICT_UPLOAD_FIELD, new File(clipUri) as unknown as Blob);
    const data = await request<PredictResponse>(
      '/predict',
      { method: 'POST', body: form },
      PREDICT_TIMEOUT_MS,
    );
    return toPrediction(data);
  },

  getDetections(): Promise<Detection[]> {
    return collectHistory((offset) => withRetry(() => request<MeResponse>(historyPath(offset))));
  },

  async sendFeedback(detectionId: string, feedback: Feedback): Promise<void> {
    await withRetry(() =>
      request(feedbackPath(detectionId), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          is_correct: feedback.isCorrect,
          correct_label: feedback.correctLabel,
        }),
      }),
    );
  },
};
