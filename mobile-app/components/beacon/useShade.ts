import { useEffect, useEffectEvent, useRef } from 'react';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { nextShadeFloor, shadeStrength } from '@/components/beacon/rippleMath';

const EASE_MS = 110;

export function useShade(level: number, active: boolean): SharedValue<number> {
  const shade = useSharedValue(0);
  const floorRef = useRef<number | null>(null);

  const onLevel = useEffectEvent((value: number) => {
    const floor = floorRef.current ?? value;
    floorRef.current = nextShadeFloor(floor, value);
    shade.set(withTiming(shadeStrength(value, floor), { duration: EASE_MS }));
  });

  const onStop = useEffectEvent(() => {
    floorRef.current = null;
    shade.set(withTiming(0, { duration: EASE_MS }));
  });

  useEffect(() => {
    if (active) onLevel(level);
    else onStop();
  }, [level, active]);

  return shade;
}
