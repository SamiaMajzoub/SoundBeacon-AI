import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/icons/Icon';
import { Radius, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  tone: 'error' | 'info';
  title?: string;
  message: string;
};

export function Notice({ tone, title, message }: Props) {
  const { colors } = useTheme();
  const color = tone === 'error' ? colors.danger : colors.accent;

  return (
    <View
      role="alert"
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={[styles.box, { backgroundColor: colors.surface, borderStartColor: color }]}>
      <Icon name={tone === 'error' ? 'warning' : 'message'} size={24} color={color} />
      <View style={styles.text}>
        {title ? <AppText weight="bold">{title}</AppText> : null}
        <AppText>{message}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.row,
    borderStartWidth: 4,
  },
  text: { flex: 1, gap: Spacing.xs },
});
