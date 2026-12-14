import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { MinTouchSize, Radius, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  description?: string;
  disabled?: boolean;
};

const TRACK_WIDTH = 56;
const TRACK_HEIGHT = 32;
const THUMB_SIZE = 24;

// Custom toggle instead of Switch: same look on iOS and Android, flips in RTL.
export function ToggleRow({ label, value, onValueChange, description, disabled = false }: Props) {
  const { colors } = useTheme();

  return (
    <Pressable
      role="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onValueChange(!value);
      }}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
      <View style={styles.text}>
        <AppText>{label}</AppText>
        {description ? (
          <AppText variant="caption" muted>
            {description}
          </AppText>
        ) : null}
      </View>
      <View
        style={[
          styles.track,
          {
            backgroundColor: value ? colors.accent : colors.hairline,
            borderColor: value ? colors.accent : colors.border,
            // flex-start/flex-end follow the layout direction, so RTL works automatically
            justifyContent: value ? 'flex-end' : 'flex-start',
          },
        ]}>
        <View
          style={[styles.thumb, { backgroundColor: value ? colors.onAccent : colors.border }]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MinTouchSize,
    gap: Spacing.md,
  },
  text: { flex: 1, gap: Spacing.xs },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
  },
});
