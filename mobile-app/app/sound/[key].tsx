import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AlertRings } from '@/components/beacon/AlertRings';
import { Icon } from '@/components/icons/Icon';
import { RadioRow } from '@/components/RadioRow';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { ListGroup } from '@/components/ui/ListGroup';
import { getSoundClass } from '@/config/soundClasses';
import { Night, PrioritySignal, Radius, Spacing } from '@/config/theme';
import { useI18n } from '@/hooks/useI18n';
import { isSoundEnabled, useSettings, type AlertPriority } from '@/hooks/useSettings';
import { effectivePriority } from '@/services/alertRules';
import { vibratePattern } from '@/services/vibration';

const PREVIEW_SIZE = 190;
const PREVIEW_BEACON = 64;

export default function SoundScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { t } = useI18n();
  const { settings, update } = useSettings();
  // Bumped on every "Feel it" press: remounts the rings so the rhythm plays again.
  const [playCount, setPlayCount] = useState(0);
  const sound = getSoundClass(key ?? '');

  if (!sound || sound.priority === 'none') return <Redirect href="/settings" />;

  const priority = effectivePriority(settings, sound);
  const choices: { value: AlertPriority; label: string; hint: string }[] = [
    { value: 'urgent', label: t.settings.priorityUrgent, hint: t.settings.priorityUrgentHint },
    { value: 'important', label: t.settings.priorityImportant, hint: t.settings.priorityImportantHint },
    { value: 'info', label: t.settings.priorityQuiet, hint: t.settings.priorityQuietHint },
  ];

  function feelIt() {
    if (!sound) return;
    vibratePattern(sound.vibration);
    setPlayCount((n) => n + 1);
  }

  return (
    <>
      <Stack.Screen options={{ title: t.sounds[sound.key] }} />
      <Screen>
        <ListGroup>
          <ToggleRow
            label={t.settings.soundOn}
            value={isSoundEnabled(settings, sound.key)}
            onValueChange={(on) => update({ enabledSounds: { ...settings.enabledSounds, [sound.key]: on } })}
          />
        </ListGroup>

        <ListGroup title={t.settings.priorityTitle}>
          {choices.map((choice) => (
            <RadioRow
              key={choice.value}
              label={choice.label}
              description={choice.hint}
              selected={priority === choice.value}
              onPress={() => update({ soundPriority: { ...settings.soundPriority, [sound.key]: choice.value } })}
            />
          ))}
        </ListGroup>

        <ListGroup title={t.settings.feelIt} footer={t.settings.feelItHint}>
          <View style={styles.preview}>
            <View style={[styles.stage, { backgroundColor: Night.background }]}>
              <AlertRings
                key={playCount}
                pattern={sound.vibration}
                color={PrioritySignal[priority]}
                size={PREVIEW_SIZE}
                coreSize={PREVIEW_BEACON}
                playing={playCount > 0}
                once>
                <View style={[styles.beacon, { backgroundColor: PrioritySignal[priority] }]}>
                  <Icon name={sound.icon} size={30} color={Night.background} />
                </View>
              </AlertRings>
            </View>
            <AppButton label={t.settings.feelIt} icon="play" onPress={feelIt} />
          </View>
        </ListGroup>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  preview: { gap: Spacing.md, paddingVertical: Spacing.md },
  stage: { borderRadius: Radius.row, alignItems: 'center', paddingVertical: Spacing.sm },
  beacon: {
    width: PREVIEW_BEACON,
    height: PREVIEW_BEACON,
    borderRadius: PREVIEW_BEACON / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
