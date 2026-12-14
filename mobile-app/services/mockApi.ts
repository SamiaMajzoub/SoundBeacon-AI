import { LOWEST_THRESHOLD } from '@/config/sensitivity';
import { ALERTABLE_CLASSES, getSoundClass } from '@/config/soundClasses';
import type { Detection, Feedback, Prediction, PredictionApi } from '@/services/api';

// 0 = test mode never alerts on its own, use Developer options > Simulate
const SOUND_PROBABILITY = 0;
const MIN_HISTORY_CONFIDENCE = LOWEST_THRESHOLD;

const history: Detection[] = [];
let counter = 0;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

function newId(): string {
  counter += 1;
  return `mock-${Date.now()}-${counter}`;
}

export const mockApi: PredictionApi & { addDetection(prediction: Prediction): void } = {
  kind: 'mock',

  async predict() {
    await wait(randomBetween(150, 450));
    const isSound = Math.random() < SOUND_PROBABILITY;
    const sound = isSound
      ? ALERTABLE_CLASSES[Math.floor(Math.random() * ALERTABLE_CLASSES.length)]
      : getSoundClass('background')!;
    const prediction: Prediction = {
      id: newId(),
      label: sound.key,
      confidence: isSound ? randomBetween(0.45, 0.98) : randomBetween(0.7, 0.99),
      priority: sound.priority,
      createdAt: new Date().toISOString(),
    };
    if (isSound && prediction.confidence >= MIN_HISTORY_CONFIDENCE) mockApi.addDetection(prediction);
    return prediction;
  },

  async getDetections() {
    await wait(300);
    return [...history];
  },

  async sendFeedback(detectionId: string, feedback: Feedback) {
    await wait(200);
    const item = history.find((d) => d.id === detectionId);
    if (item) {
      item.isCorrect = feedback.isCorrect;
      item.correctLabel = feedback.correctLabel;
    }
  },

  addDetection(prediction: Prediction) {
    history.unshift({ ...prediction, isCorrect: null, correctLabel: null });
  },
};
