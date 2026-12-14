import { DEFAULT_CONFIDENCE_THRESHOLD } from '@/config/soundClasses';

// 0.55, not 0.5: YAMNet v1 scores a faint room hiss as a fire alarm at about 0.52-0.54
export const SENSITIVITY_LEVELS = [
  { key: 'more', threshold: 0.55 },
  { key: 'balanced', threshold: DEFAULT_CONFIDENCE_THRESHOLD },
  { key: 'fewer', threshold: 0.8 },
] as const;

export const LOWEST_THRESHOLD = Math.min(...SENSITIVITY_LEVELS.map((level) => level.threshold));

export function nearestSensitivity(threshold: number | undefined): number {
  if (typeof threshold !== 'number' || !Number.isFinite(threshold)) return DEFAULT_CONFIDENCE_THRESHOLD;
  return SENSITIVITY_LEVELS.reduce<number>(
    (best, level) => (Math.abs(level.threshold - threshold) < Math.abs(best - threshold) ? level.threshold : best),
    SENSITIVITY_LEVELS[0].threshold,
  );
}
