import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { MinTouchSize, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
};

export function RadioRow({ label, description, selected, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="radio"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: selected }}
      onPress={() => {
        if (selected) return;
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.radio, { borderColor: selected ? colors.accent : colors.border }]}>
        {selected ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
      </View>
      <View style={styles.text}>
        <AppText bold={selected}>{label}</AppText>
        {description ? (
          <AppText variant="caption" muted>
            {description}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: MinTouchSize,
    paddingVertical: Spacing.xs,
  },
  text: { flex: 1, gap: 2 },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
