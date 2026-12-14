import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { ALERTABLE_CLASSES, type SoundClassKey } from '@/config/soundClasses';
import { Spacing } from '@/config/theme';
import { useI18n } from '@/hooks/useI18n';

type Tone = { background: string; foreground: string; border?: string };

type Props = {
  exclude?: string;
  onPick: (key: SoundClassKey | null) => void;
  onCancel: () => void;
  textColor?: string;
  choiceTone?: Tone;
  secondaryTone?: Tone;
};

export function LabelPicker({
  exclude,
  onPick,
  onCancel,
  textColor,
  choiceTone,
  secondaryTone,
}: Props) {
  const { t } = useI18n();

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <AppText variant="title" center color={textColor}>
          {t.feedback.whatWasIt}
        </AppText>
        <AppText center color={textColor} muted={!textColor}>
          {t.feedback.whatWasItHint}
        </AppText>
      </View>
      {ALERTABLE_CLASSES.filter((c) => c.key !== exclude).map((sound) => (
        <AppButton
          key={sound.key}
          label={t.sounds[sound.key]}
          variant="secondary"
          tone={choiceTone}
          onPress={() => onPick(sound.key)}
        />
      ))}
      <AppButton
        label={t.feedback.otherNotSure}
        variant="secondary"
        tone={choiceTone}
        onPress={() => onPick(null)}
      />
      <AppButton
        label={t.feedback.cancel}
        variant="secondary"
        tone={secondaryTone}
        onPress={onCancel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.sm },
  header: { gap: Spacing.xs, marginBottom: Spacing.sm },
});
