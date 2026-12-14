import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { priorityInk, priorityTint } from '@/components/history/priorityInk';
import { IconDisc } from '@/components/ui/IconDisc';
import { getSoundClass } from '@/config/soundClasses';
import { MinTouchSize, Spacing, type Priority } from '@/config/theme';
import { formatPercent, formatTime } from '@/i18n/format';
import { useI18n } from '@/hooks/useI18n';
import { useTheme } from '@/hooks/useTheme';
import type { Detection } from '@/services/api';

type Props = {
  item: Detection;
  priority: Priority;
  onPress: () => void;
};

export function DetectionRow({ item, priority, onPress }: Props) {
  const { colors, scheme } = useTheme();
  const { t, language } = useI18n();
  const sound = getSoundClass(item.label);
  const name = sound ? t.sounds[sound.key] : t.history.unknownSound;
  const details = `${formatTime(item.createdAt, language)} · ${t.history.sure(formatPercent(item.confidence, language))}`;
  const state = item.isCorrect === true ? t.history.correct : item.isCorrect === false ? t.history.wrong : null;

  return (
    <Pressable
      role="button"
      accessibilityLabel={[name, details, state].filter(Boolean).join('. ')}
      accessibilityHint={t.history.wasThisRight}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <IconDisc
        name={sound?.icon ?? 'ear'}
        size={40}
        color={priorityInk(priority, scheme)}
        background={priorityTint(priority, scheme)}
      />
      <View style={styles.text}>
        <AppText weight="bold">{name}</AppText>
        <AppText variant="caption" muted>
          {details}
        </AppText>
      </View>
      {state ? (
        <AppText
          variant="caption"
          weight="bold"
          color={item.isCorrect ? colors.success : colors.textMuted}>
          {state}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: MinTouchSize + 8,
    paddingVertical: Spacing.sm,
  },
  text: { flex: 1, gap: 2 },
});
