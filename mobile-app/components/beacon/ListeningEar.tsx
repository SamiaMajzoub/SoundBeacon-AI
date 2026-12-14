import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { earPulseScale, levelBar } from '@/components/beacon/rippleMath';
import { useShade } from '@/components/beacon/useShade';
import { Icon, type IconName } from '@/components/icons/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';

type Props = {
  level: number;
  active: boolean;
  icon: IconName;
  color: string;
  size: number;
};

const WIGGLE_MS = 700;
// bar centers as a share of the icon size (the ear drawing spans about -0.21..0.25)
const BAR_OFFSETS = [-0.8, -0.65, -0.5, 0.54, 0.69, 0.84];

export function ListeningEar({ level, active, icon, color, size }: Props) {
  const reduceMotion = useReduceMotion();
  const moving = active && !reduceMotion;
  const shade = useShade(level, moving);
  const phase = useSharedValue(0);

  useEffect(() => {
    if (!moving) {
      cancelAnimation(phase);
      phase.set(0);
      return;
    }
    phase.set(0);
    phase.set(withRepeat(withTiming(1, { duration: WIGGLE_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(phase);
  }, [moving, phase]);

  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: earPulseScale(shade.get()) }] }));
  const width = size * 1.9;

  return (
    <Animated.View style={[{ width, height: size }, styles.row, pulse]}>
      {active
        ? BAR_OFFSETS.map((offset, index) => (
            <Bar
              key={offset}
              index={index}
              left={width / 2 + offset * size}
              size={size}
              color={color}
              phase={phase}
              shade={shade}
            />
          ))
        : null}
      <View style={{ width: size, height: size }}>
        <Icon name={icon} size={size} strokeWidth={2} color={color} />
      </View>
    </Animated.View>
  );
}

function Bar({
  index,
  left,
  size,
  color,
  phase,
  shade,
}: {
  index: number;
  left: number;
  size: number;
  color: string;
  phase: SharedValue<number>;
  shade: SharedValue<number>;
}) {
  const maxHeight = size * 0.58;
  const barWidth = Math.max(4, size * 0.08);
  const animated = useAnimatedStyle(() => {
    const look = levelBar(shade.get(), index, phase.get());
    const height = maxHeight * look.height;
    return { height, top: (size - height) / 2, opacity: look.opacity };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.bar,
        { left: left - barWidth / 2, width: barWidth, borderRadius: barWidth / 2, backgroundColor: color },
        animated,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute' },
});
