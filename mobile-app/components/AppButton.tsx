import * as Haptics from 'expo-haptics';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/icons/Icon';
import { MinTouchSize, Night, Radius, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Variant = 'primary' | 'secondary' | 'success' | 'danger' | 'plain';
type Surface = 'theme' | 'night' | 'fill';
type Colors = { background: string; foreground: string; border?: string };

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  surface?: Surface;
  fillColor?: string;
  icon?: IconName;
  tone?: Colors;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  surface = 'theme',
  fillColor = '#000000',
  icon,
  tone,
  disabled = false,
  loading = false,
  accessibilityHint,
  style,
}: Props) {
  const { colors } = useTheme();

  const palettes: Record<Surface, Record<Variant, Colors>> = {
    theme: {
      primary: { background: colors.accent, foreground: colors.onAccent },
      secondary: { background: 'transparent', foreground: colors.text, border: colors.border },
      success: { background: colors.success, foreground: colors.onSuccess },
      danger: { background: colors.danger, foreground: colors.onDanger },
      plain: { background: 'transparent', foreground: colors.accent },
    },
    night: {
      primary: { background: Night.signal, foreground: Night.onSignal },
      secondary: { background: 'transparent', foreground: Night.text, border: 'rgba(255,255,255,0.28)' },
      success: { background: Night.signal, foreground: Night.onSignal },
      danger: { background: '#FF6B61', foreground: '#000000' },
      plain: { background: 'transparent', foreground: Night.signal },
    },
    fill: {
      primary: { background: '#FFFFFF', foreground: fillColor },
      secondary: { background: 'transparent', foreground: '#FFFFFF', border: 'rgba(255,255,255,0.7)' },
      success: { background: '#FFFFFF', foreground: fillColor },
      danger: { background: '#FFFFFF', foreground: fillColor },
      plain: { background: 'transparent', foreground: '#FFFFFF' },
    },
  };
  const c = tone ?? palettes[surface][variant];
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      disabled={inactive}
      role="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: c.background,
          borderColor: c.border ?? 'transparent',
          borderWidth: c.border ? 1.5 : 0,
          opacity: disabled ? 0.45 : pressed ? 0.78 : 1,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={c.foreground} size="small" />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} size={22} color={c.foreground} strokeWidth={2.2} /> : null}
          <AppText variant="large" weight="heavy" center color={c.foreground} style={styles.label}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MinTouchSize,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm },
  label: { flexShrink: 1 },
});
