import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Ring } from '@/components/beacon/Ring';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { pulseCycleMs, pulseOnsets, rippleMotionEnabled } from '@/components/beacon/rippleMath';

type Props = {
  pattern: readonly number[];
  color: string;
  size: number;
  coreSize: number;
  playing: boolean;
  once?: boolean;
  children?: ReactNode;
};

const RING_LIFE_MS = 1200;

export function AlertRings({ pattern, color, size, coreSize, playing, once = false, children }: Props) {
  const reduceMotion = useReduceMotion();
  const [rings, setRings] = useState<number[]>([]);
  const nextIdRef = useRef(0);
  const moving = playing && rippleMotionEnabled(reduceMotion);

  useEffect(() => {
    if (!moving) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const emit = () => {
      nextIdRef.current += 1;
      const id = nextIdRef.current;
      setRings((current) => [...current.slice(-5), id]);
      timers.push(setTimeout(() => setRings((current) => current.filter((r) => r !== id)), RING_LIFE_MS + 100));
    };
    const playPattern = () => {
      for (const onset of pulseOnsets(pattern)) timers.push(setTimeout(emit, onset));
    };
    playPattern();
    const repeat = once ? null : setInterval(playPattern, pulseCycleMs(pattern));
    return () => {
      timers.forEach(clearTimeout);
      if (repeat) clearInterval(repeat);
    };
  }, [moving, once, pattern]);

  const center = size / 2;
  const r0 = coreSize / 2 + 2;
  const rMax = size / 2 - 2;

  return (
    <View
      style={[styles.box, { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {moving
        ? rings.map((id) => (
            <Ring key={id} cx={center} cy={center} r0={r0} rMax={rMax} strength={0.7} color={color} lifeMs={RING_LIFE_MS} />
          ))
        : (
            <View
              style={{
                position: 'absolute',
                left: center - rMax * 0.8,
                top: center - rMax * 0.8,
                width: rMax * 1.6,
                height: rMax * 1.6,
                borderRadius: rMax * 0.8,
                borderWidth: 2,
                borderColor: color,
                opacity: 0.35,
              }}
            />
          )}
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  center: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
});
