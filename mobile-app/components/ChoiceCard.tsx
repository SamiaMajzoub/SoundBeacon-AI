import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/icons/Icon';
import { IconDisc } from '@/components/ui/IconDisc';
import { Radius, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  icon: IconName;
  title: string;
  description: string;
  selected: boolean;
  onPress: () => void;
};

export function ChoiceCard({ icon, title, description, selected, onPress }: Props) {
  const { colors } = useTheme();

  return (
    <Pressable
      role="radio"
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityState={{ checked: selected }}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor: selected ? colors.accent : colors.hairline,
          backgroundColor: colors.surface,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <IconDisc
        name={icon}
        size={52}
        color={selected ? colors.onAccent : colors.accent}
        background={selected ? colors.accent : colors.hairline}
      />
      <View style={styles.text}>
        <AppText variant="large" weight="heavy">
          {title}
        </AppText>
        <AppText muted>{description}</AppText>
      </View>
      <View style={[styles.check, { borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accent : 'transparent' }]}>
        {selected ? <Icon name="check" size={18} color={colors.onAccent} strokeWidth={2.6} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.button,
    borderWidth: 2,
  },
  text: { flex: 1, gap: Spacing.xs },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
