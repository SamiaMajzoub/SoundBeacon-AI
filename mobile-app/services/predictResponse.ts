import { getSoundClass } from '@/config/soundClasses';
import type { Prediction } from '@/services/api';

// POST /predict reads the clip from this multipart field.
export const PREDICT_UPLOAD_FIELD = 'audio';

// The backend returns prediction_id, label, confidence and model_version.
// Priority and time are filled in here (and the id, if it's ever missing).
export type PredictResponse = {
  label: string;
  confidence: number;
  model_version?: string;
  prediction_id?: string;
  created_at?: string;
};

let counter = 0;

export function toPrediction(data: PredictResponse, now: Date = new Date()): Prediction {
  counter += 1;
  return {
    id: data.prediction_id ?? `clip-${now.getTime()}-${counter}`,
    label: data.label,
    confidence: data.confidence,
    priority: getSoundClass(data.label)?.priority ?? 'none',
    createdAt: data.created_at ?? now.toISOString(),
  };
}
