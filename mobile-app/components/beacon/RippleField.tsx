import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useShade } from '@/components/beacon/useShade';

import {
  auraAppearance,
  maxRippleRadius,
  nextNoiseFloor,
  RIPPLE_LIFE_MS,
  rippleMotionEnabled,
  rippleStrength,
  shouldEmit,
  waveAppearance,
} from '@/components/beacon/rippleMath';
import { useReduceMotion } from '@/hooks/useReduceMotion';

type Props = {
  level: number;
  active: boolean;
  idleRings?: boolean;
  color: string;
  coreSize?: number;
  children?: ReactNode;
};

type RingSpec = { id: number; strength: number; color: string };

const MAX_RINGS = 8;

export function RippleField({ level, active, color, coreSize = 70, idleRings = false, children }: Props) {
  const reduceMotion = useReduceMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [rings, setRings] = useState<RingSpec[]>([]);
  const floorRef = useRef<number | null>(null);
  const lastEmitRef = useRef(0);
  const nextIdRef = useRef(0);
  const moving = active && rippleMotionEnabled(reduceMotion);
  const aura = useShade(level, moving);

  const onLevel = useEffectEvent((value: number) => {
    const floor = floorRef.current ?? value;
    floorRef.current = nextNoiseFloor(floor, value);
    const strength = rippleStrength(value, floor);
    const now = Date.now();
    if (!shouldEmit(value, floor, now - lastEmitRef.current)) return;
    lastEmitRef.current = now;
    nextIdRef.current += 1;
    const id = nextIdRef.current;
    setRings((current) => [...current.slice(-(MAX_RINGS - 1)), { id, strength, color }]);
    setTimeout(() => setRings((current) => current.filter((r) => r.id !== id)), RIPPLE_LIFE_MS + 100);
  });

  const onStopped = useEffectEvent(() => {
    floorRef.current = null;
  });

  useEffect(() => {
    if (moving) onLevel(level);
    else onStopped();
  }, [level, moving]);

  const cx = size.width / 2;
  const cy = size.height / 2;
  const rMax = maxRippleRadius(size.width, size.height);
  const r0 = coreSize / 2 + 2;
  const canDraw = size.width > 0 && rMax > r0;
  const geometry = { cx, cy, r0, rMax };

  return (
    <View
      style={styles.field}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <View style={styles.layer} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {canDraw && active ? (
          <>
            <AuraLayer which="outer" aura={aura} color={color} geometry={geometry} />
            <AuraLayer which="inner" aura={aura} color={color} geometry={geometry} />
          </>
        ) : null}
        {canDraw && moving
          ? rings.map((ring) => (
              <Wave key={ring.id} strength={ring.strength} color={ring.color} geometry={geometry} />
            ))
          : null}
        {canDraw && !active && idleRings
          ? [
              { r: r0 + (rMax - r0) * 0.35, opacity: 0.22 },
              { r: r0 + (rMax - r0) * 0.8, opacity: 0.1 },
            ].map(({ r, opacity }) => (
              <View
                key={r}
                style={{
                  position: 'absolute',
                  left: cx - r,
                  top: cy - r,
                  width: r * 2,
                  height: r * 2,
                  borderRadius: r,
                  borderWidth: 2,
                  borderColor: color,
                  opacity,
                }}
              />
            ))
          : null}
      </View>
      <View style={styles.center} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

function AuraLayer({
  which,
  aura,
  color,
  geometry,
}: {
  which: 'inner' | 'outer';
  aura: SharedValue<number>;
  color: string;
  geometry: { cx: number; cy: number; r0: number; rMax: number };
}) {
  const { cx, cy, r0, rMax } = geometry;
  const animated = useAnimatedStyle(() => {
    const look = auraAppearance(aura.get())[which];
    const r = r0 + (rMax - r0) * look.size;
    return { width: r * 2, height: r * 2, borderRadius: r, left: cx - r, top: cy - r, opacity: look.opacity };
  });
  return <Animated.View style={[{ position: 'absolute', backgroundColor: color }, animated]} />;
}

function Wave({
  strength,
  color,
  geometry,
}: {
  strength: number;
  color: string;
  geometry: { cx: number; cy: number; r0: number; rMax: number };
}) {
  const { cx, cy, r0, rMax } = geometry;
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withTiming(1, { duration: RIPPLE_LIFE_MS, easing: Easing.linear }));
  }, [progress]);
  const animated = useAnimatedStyle(() => {
    const look = waveAppearance(progress.get(), strength);
    const r = r0 + (rMax - r0) * look.growth;
    return { width: r * 2, height: r * 2, borderRadius: r, left: cx - r, top: cy - r, opacity: look.opacity };
  });
  return <Animated.View style={[{ position: 'absolute', backgroundColor: color }, animated]} />;
}

const styles = StyleSheet.create({
  field: { flex: 1, alignSelf: 'stretch' },
  layer: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
  center: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
});
