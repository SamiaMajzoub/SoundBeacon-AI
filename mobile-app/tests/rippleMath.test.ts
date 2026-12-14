import { expect, test } from '@jest/globals';

import {
  auraAppearance,
  earPulseScale,
  levelBar,
  levelFromDb,
  nextShadeFloor,
  shadeStrength,
  waveAppearance,
  maxRippleRadius,
  nextNoiseFloor,
  pulseCycleMs,
  pulseOnsets,
  ringAppearance,
  rippleMotionEnabled,
  rippleStrength,
  shouldEmit,
} from '@/components/beacon/rippleMath';

test('a quiet room stays still', () => {
  let floor = 0.3;
  for (let i = 0; i < 50; i++) floor = nextNoiseFloor(floor, 0.3 + (i % 2) * 0.02);
  expect(shouldEmit(0.33, floor, 1000)).toBe(false);
});

test('a loud sound emits a ripple', () => {
  expect(shouldEmit(0.75, 0.3, 400)).toBe(true);
});

test('ripples are spaced out, faster for louder sounds', () => {
  expect(shouldEmit(0.75, 0.3, 250)).toBe(false);
  expect(shouldEmit(0.45, 0.3, 450)).toBe(false);
  expect(shouldEmit(0.45, 0.3, 600)).toBe(true);
});

test('the noise floor drops fast and rises slowly', () => {
  expect(nextNoiseFloor(0.5, 0.2)).toBeCloseTo(0.35);
  expect(nextNoiseFloor(0.2, 0.8)).toBeCloseTo(0.212);
});

test('strength is how far the level is above the floor, capped at 1', () => {
  expect(rippleStrength(0.5, 0.3)).toBeCloseTo(0.5);
  expect(rippleStrength(1, 0.1)).toBe(1);
  expect(rippleStrength(0.2, 0.3)).toBe(0);
});

test('ripples fit inside the area', () => {
  expect(maxRippleRadius(236, 214)).toBe(97);
  expect(maxRippleRadius(300, 120, 6)).toBe(54);
});

test('a ring starts strong and fades out completely', () => {
  const start = ringAppearance(0, 1);
  expect(start.growth).toBe(0);
  expect(start.opacity).toBe(1);
  expect(start.width).toBeCloseTo(6.5);
  expect(ringAppearance(1, 1).opacity).toBe(0);
  expect(ringAppearance(1, 1).growth).toBe(1);
});

test('alert pulses follow the vibration rhythm', () => {
  expect(pulseOnsets([250, 100, 250, 100, 250, 100, 250])).toEqual([0, 350, 700, 1050]);
  expect(pulseOnsets([200, 300, 600])).toEqual([0, 500]);
  expect(pulseCycleMs([200, 300, 600])).toBe(2500);
});

test('Reduce Motion turns ripple motion off', () => {
  expect(rippleMotionEnabled(true)).toBe(false);
  expect(rippleMotionEnabled(false)).toBe(true);
});

test('a quiet room shows a soft, still shadow around the ear', () => {
  const quiet = auraAppearance(0);
  expect(quiet.inner.opacity).toBeGreaterThan(0);
  expect(quiet.outer.opacity).toBeGreaterThan(0);
  expect(quiet.outer.size).toBeGreaterThan(quiet.inner.size);
});

test('louder sound makes the shadow bigger and brighter, but never past the area', () => {
  const quiet = auraAppearance(0);
  const loud = auraAppearance(1);
  expect(loud.inner.size).toBeGreaterThan(quiet.inner.size);
  expect(loud.outer.size).toBeGreaterThan(quiet.outer.size);
  expect(loud.inner.opacity).toBeGreaterThan(quiet.inner.opacity);
  expect(loud.outer.opacity).toBeGreaterThan(quiet.outer.opacity);
  expect(loud.outer.size).toBeLessThanOrEqual(1);
  expect(auraAppearance(5).outer.size).toBeLessThanOrEqual(1);
});

test('the shades react to ordinary sound, not only loud sound', () => {
  const quiet = shadeStrength(0.3, 0.3);
  expect(quiet).toBeGreaterThan(0);
  expect(quiet).toBeLessThan(0.2);
  expect(shadeStrength(0.42, 0.3)).toBeGreaterThan(0.6);
  expect(shadeStrength(0.6, 0.3)).toBe(1);
  expect(shadeStrength(0.1, 0.3)).toBe(0);
});

test('a soft wave starts visible, fades out completely, and is stronger for louder sounds', () => {
  expect(waveAppearance(0, 1).opacity).toBeGreaterThan(0);
  expect(waveAppearance(0, 1).growth).toBe(0);
  expect(waveAppearance(1, 1).opacity).toBe(0);
  expect(waveAppearance(1, 1).growth).toBe(1);
  expect(waveAppearance(0.3, 1).opacity).toBeGreaterThan(waveAppearance(0.3, 0.2).opacity);
});

test('a small sound visibly moves the shades', () => {
  expect(shadeStrength(0.33, 0.3)).toBeGreaterThan(0.35);
});

test('a steady soft sound keeps the shades raised instead of fading back to rest', () => {
  let floor = 0.3;
  for (let i = 0; i < 50; i++) floor = nextShadeFloor(floor, 0.33);
  expect(shadeStrength(0.33, floor)).toBeGreaterThan(0.3);
  expect(nextShadeFloor(0.4, 0.2)).toBeLessThan(0.35);
});

test('very quiet sounds still register (the scale reaches down to -75 dB)', () => {
  expect(levelFromDb(-80)).toBe(0);
  expect(levelFromDb(-75)).toBe(0);
  expect(levelFromDb(-62)).toBeGreaterThan(0.15);
  expect(levelFromDb(-5)).toBe(1);
  expect(levelFromDb(-40)).toBeGreaterThan(levelFromDb(-42));
});

test('the ear pulses with the sound and rests at normal size when quiet', () => {
  expect(earPulseScale(0)).toBe(1);
  expect(earPulseScale(1)).toBeCloseTo(1.12);
  expect(earPulseScale(0.5)).toBeGreaterThan(1);
});

test('the level bars rest small and even in a quiet room', () => {
  const heights = [0, 1, 2, 3, 4, 5].map((i) => levelBar(0, i, 0.3).height);
  for (const h of heights) expect(h).toBeCloseTo(heights[0]);
  expect(heights[0]).toBeGreaterThan(0);
  expect(levelBar(0, 0, 0.3).opacity).toBeGreaterThan(0.4);
});

test('the level bars grow and brighten with sound, tallest next to the ear, never past full height', () => {
  const average = (i: number) => {
    let sum = 0;
    for (let p = 0; p < 1; p += 0.05) sum += levelBar(1, i, p).height;
    return sum / 20;
  };
  expect(average(2)).toBeGreaterThan(average(0));
  expect(average(3)).toBeGreaterThan(average(5));
  expect(levelBar(1, 2, 0.3).height).toBeGreaterThan(levelBar(0, 2, 0.3).height);
  expect(levelBar(1, 2, 0.3).opacity).toBeGreaterThan(levelBar(0, 2, 0.3).opacity);
  for (let p = 0; p < 1; p += 0.05) for (let i = 0; i < 6; i++) expect(levelBar(1, i, p).height).toBeLessThanOrEqual(1);
});
