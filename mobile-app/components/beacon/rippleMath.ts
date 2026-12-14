export const RIPPLE_LIFE_MS = 2600;

const EMIT_MARGIN = 0.08;
const FULL_STRENGTH = 0.4;
const PULSE_PAUSE_MS = 1400;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function nextNoiseFloor(floor: number, level: number): number {
  const rate = level < floor ? 0.5 : 0.02;
  return floor + (level - floor) * rate;
}

export function rippleStrength(level: number, floor: number): number {
  return clamp((level - floor) / FULL_STRENGTH, 0, 1);
}

export function shouldEmit(level: number, floor: number, msSinceLast: number): boolean {
  if (level - floor <= EMIT_MARGIN) return false;
  const gap = 300 + (1 - rippleStrength(level, floor)) * 300;
  return msSinceLast >= gap;
}

export function maxRippleRadius(width: number, height: number, margin = 10): number {
  return Math.min(width, height) / 2 - margin;
}

export function ringAppearance(
  progress: number,
  strength: number,
): { growth: number; opacity: number; width: number } {
  'worklet';
  const p = Math.min(1, Math.max(0, progress));
  return {
    growth: 1 - (1 - p) ** 2.2,
    opacity: (1 - p) ** 1.6 * (0.25 + 0.75 * strength),
    width: (1.5 + 5 * strength) * (1 - 0.6 * p),
  };
}

export function pulseOnsets(pattern: readonly number[]): number[] {
  const onsets: number[] = [];
  let t = 0;
  pattern.forEach((ms, i) => {
    if (i % 2 === 0) onsets.push(t);
    t += ms;
  });
  return onsets;
}

export function pulseCycleMs(pattern: readonly number[]): number {
  return pattern.reduce((sum, ms) => sum + ms, 0) + PULSE_PAUSE_MS;
}

export function rippleMotionEnabled(reduceMotion: boolean): boolean {
  return !reduceMotion;
}

export function auraAppearance(strength: number): {
  inner: { size: number; opacity: number };
  outer: { size: number; opacity: number };
} {
  'worklet';
  const s = Math.min(1, Math.max(0, strength));
  return {
    inner: { size: 0.14 + 0.46 * s, opacity: 0.12 + 0.26 * s },
    outer: { size: 0.3 + 0.62 * s, opacity: 0.05 + 0.18 * s },
  };
}

export function shadeStrength(level: number, floor: number): number {
  return clamp(0.06 + (level - floor) * 12, 0, 1);
}

export function nextShadeFloor(floor: number, level: number): number {
  const rate = level < floor ? 0.3 : 0.004;
  return floor + (level - floor) * rate;
}

export function waveAppearance(progress: number, strength: number): { growth: number; opacity: number } {
  'worklet';
  const p = Math.min(1, Math.max(0, progress));
  return { growth: 1 - (1 - p) ** 1.8, opacity: (1 - p) ** 1.5 * (0.08 + 0.22 * strength) };
}

export function levelFromDb(db: number): number {
  return clamp((db + 75) / 70, 0, 1);
}

export function earPulseScale(shade: number): number {
  'worklet';
  return 1 + 0.12 * Math.min(1, Math.max(0, shade));
}

const BAR_WEIGHTS = [0.55, 0.85, 1, 1, 0.85, 0.55];

export function levelBar(shade: number, index: number, phase: number): { height: number; opacity: number } {
  'worklet';
  const s = Math.min(1, Math.max(0, shade));
  const wiggle = 0.75 + 0.25 * Math.sin(2 * Math.PI * phase + 1.3 * index);
  return { height: 0.17 + 0.83 * s * BAR_WEIGHTS[index] * wiggle, opacity: 0.55 + 0.45 * s };
}
