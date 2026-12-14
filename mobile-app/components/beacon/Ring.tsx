import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ringAppearance } from '@/components/beacon/rippleMath';

type Props = {
  cx: number;
  cy: number;
  r0: number;
  rMax: number;
  strength: number;
  color: string;
  lifeMs: number;
  opacityScale?: number;
};

// Animates the real size (not scale) so the stroke width stays the same.
export function Ring({ cx, cy, r0, rMax, strength, color, lifeMs, opacityScale = 1 }: Props) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(1, { duration: lifeMs, easing: Easing.linear }));
  }, [progress, lifeMs]);

  const animated = useAnimatedStyle(() => {
    const look = ringAppearance(progress.get(), strength);
    const r = r0 + (rMax - r0) * look.growth;
    return {
      width: r * 2,
      height: r * 2,
      borderRadius: r,
      left: cx - r,
      top: cy - r,
      borderWidth: look.width,
      opacity: look.opacity * opacityScale,
    };
  });

  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', borderColor: color }, animated]} />
  );
}
