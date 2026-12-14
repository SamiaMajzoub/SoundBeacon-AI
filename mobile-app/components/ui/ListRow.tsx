import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/icons/Icon';
import { IconDisc } from '@/components/ui/IconDisc';
import { MinTouchSize, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: IconName;
  iconColor?: string;
  iconBackground?: string;
  onPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
  accessory?: ReactNode;
  accessibilityHint?: string;
};

export function ListRow({
  title,
  subtitle,
  value,
  icon,
  iconColor,
  iconBackground,
  onPress,
  showChevron = !!onPress,
  destructive = false,
  accessory,
  accessibilityHint,
}: Props) {
  const { colors } = useTheme();
  const content = (
    <>
      {icon ? (
        <IconDisc
          name={icon}
          size={34}
          color={iconColor ?? colors.accent}
          background={iconBackground ?? colors.hairline}
        />
      ) : null}
      <View style={styles.text}>
        <AppText color={destructive ? colors.danger : undefined} weight={destructive ? 'bold' : undefined}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" muted>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText muted style={styles.value} numberOfLines={1}>
          {value}
        </AppText>
      ) : null}
      {accessory}
      {showChevron ? <Icon name="chevron" size={20} color={colors.textMuted} /> : null}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;

  return (
    <Pressable
      role="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityHint={accessibilityHint ?? subtitle}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: MinTouchSize,
    paddingVertical: Spacing.sm,
  },
  text: { flex: 1, gap: 2 },
  value: { maxWidth: '45%' },
});
