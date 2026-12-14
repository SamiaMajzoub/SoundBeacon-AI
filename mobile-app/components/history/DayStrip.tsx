import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { priorityInk } from '@/components/history/priorityInk';
import type { Priority } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  marks: { fraction: number; priority: Priority }[];
  startLabel: string;
  endLabel: string;
  accessibilityLabel: string;
};

export function DayStrip({ marks, startLabel, endLabel, accessibilityLabel }: Props) {
  const { colors, scheme } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={styles.wrapper}>
      <View style={styles.track}>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
        {marks.map((mark, i) => (
          <View
            key={`${mark.fraction}-${i}`}
            style={[
              styles.mark,
              { start: `${Math.min(99, mark.fraction * 100)}%`, backgroundColor: priorityInk(mark.priority, scheme) },
            ]}
          />
        ))}
        <View style={[styles.now, { backgroundColor: colors.text }]} />
      </View>
      <View style={styles.labels}>
        <AppText variant="caption" muted>
          {startLabel}
        </AppText>
        <AppText variant="caption" muted>
          {endLabel}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 4 },
  track: { height: 28, justifyContent: 'center' },
  line: { height: 1.5, borderRadius: 1 },
  mark: { position: 'absolute', top: 3, width: 5, height: 22, borderRadius: 3, marginStart: -2 },
  now: { position: 'absolute', end: 0, top: 0, width: 2, height: 28, borderRadius: 1 },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
});
