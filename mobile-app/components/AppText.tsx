import { StyleSheet, Text, type TextProps } from 'react-native';

import { FontSize } from '@/config/theme';
import { fontFamilyFor, SYSTEM_WEIGHTS, type FontWeightName } from '@/config/typography';
import { useI18n } from '@/hooks/useI18n';
import { useTheme } from '@/hooks/useTheme';

type Variant = keyof typeof FontSize;

type Props = TextProps & {
  variant?: Variant;
  muted?: boolean;
  color?: string;
  bold?: boolean;
  weight?: FontWeightName;
  center?: boolean;
};

export function AppText({
  variant = 'body',
  muted = false,
  color,
  bold,
  weight,
  center,
  style,
  ...rest
}: Props) {
  const { colors } = useTheme();
  const { language } = useI18n();
  const isHeading = variant === 'title' || variant === 'display';
  const resolvedWeight: FontWeightName = weight ?? (bold ? 'bold' : isHeading ? 'heavy' : 'regular');
  const fontFamily = fontFamilyFor(resolvedWeight, language);

  return (
    <Text
      role={isHeading ? 'heading' : undefined}
      style={[
        {
          fontSize: FontSize[variant],
          lineHeight: Math.round(FontSize[variant] * 1.3),
          color: color ?? (muted ? colors.textMuted : colors.text),
        },
        // A custom font has one file per weight; the system font (Arabic) uses fontWeight.
        fontFamily ? { fontFamily } : { fontWeight: SYSTEM_WEIGHTS[resolvedWeight] },
        center && styles.center,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
