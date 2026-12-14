import { useState, type ReactNode, type Ref } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';

import { AppText } from '@/components/AppText';
import { FontSize, MinTouchSize, Radius, Spacing } from '@/config/theme';
import { fontFamilyFor } from '@/config/typography';
import { useI18n } from '@/hooks/useI18n';
import { useTheme } from '@/hooks/useTheme';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  hint?: string;
  accessory?: ReactNode;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, error, hint, accessory, ref, onFocus, onBlur, ...input }: Props) {
  const { colors } = useTheme();
  const { language } = useI18n();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.accent : colors.border;

  return (
    <View style={styles.wrapper}>
      <AppText bold>{label}</AppText>
      <View style={[styles.field, { borderColor, backgroundColor: colors.surface }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.text, fontFamily: fontFamilyFor('regular', language) }]}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...input}
        />
        {accessory}
      </View>
      {error ? (
        <AppText variant="caption" color={colors.danger} role="alert">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" muted>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.xs },
  field: {
    minHeight: MinTouchSize,
    borderWidth: 1.5,
    borderRadius: Radius.row,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: FontSize.body,
    paddingVertical: Spacing.sm,
  },
});
