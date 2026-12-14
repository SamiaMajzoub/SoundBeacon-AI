import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import type { IconName } from '@/components/icons/Icon';
import { IconDisc } from '@/components/ui/IconDisc';
import { Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  icon: IconName;
  iconColor: string;
  iconBackground: string;
  title: string;
  subtitle: string;
  titleColor?: string;
  action?: { label: string; onPress: () => void };
  centered?: boolean;
};

export function StatusLine({ icon, iconColor, iconBackground, title, subtitle, titleColor, action, centered = false }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrapper} accessibilityLiveRegion="polite">
      <View style={[styles.row, centered && styles.rowCentered]} accessible accessibilityLabel={`${title}. ${subtitle}`}>
        <IconDisc name={icon} color={iconColor} background={iconBackground} />
        <View style={centered ? styles.textCentered : styles.text}>
          <AppText variant="large" weight="heavy" color={titleColor ?? colors.text}>
            {title}
          </AppText>
          <AppText variant="caption" muted>
            {subtitle}
          </AppText>
        </View>
      </View>
      {action ? (
        <AppButton label={action.label} onPress={action.onPress} variant="secondary" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  text: { flex: 1, gap: 2 },
  rowCentered: { justifyContent: 'center' },
  textCentered: { flexShrink: 1, gap: 2 },
});
