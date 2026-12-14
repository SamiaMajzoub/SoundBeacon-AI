import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { priorityInk, priorityTint } from '@/components/history/priorityInk';
import { RadioRow } from '@/components/RadioRow';
import { Screen } from '@/components/Screen';
import { ToggleRow } from '@/components/ToggleRow';
import { ListGroup } from '@/components/ui/ListGroup';
import { ListRow } from '@/components/ui/ListRow';
import { THEME_CHOICES } from '@/config/appearance';
import { ALERTABLE_CLASSES } from '@/config/soundClasses';
import { Spacing, type Priority } from '@/config/theme';
import { LANGUAGE_NAMES, LANGUAGES } from '@/i18n';
import { formatPercent } from '@/i18n/format';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useListening } from '@/hooks/useListening';
import { isSoundEnabled, SENSITIVITY_LEVELS, useSettings } from '@/hooks/useSettings';
import { useTheme } from '@/hooks/useTheme';
import { effectivePriority } from '@/services/alertRules';

const DEV_OPTIONS_KEY = 'soundbeacon.developerOptions';
const UNLOCK_TAPS = 5;
const TAP_WINDOW_MS = 3000;

export default function SettingsScreen() {
  const { scheme } = useTheme();
  const { t, language, setLanguage, deviceLanguage, followsDevice } = useI18n();
  const { session, signOut } = useAuth();
  const { simulate } = useListening();
  const { settings, update } = useSettings();
  const [devOptions, setDevOptions] = useState(false);
  const versionTaps = useRef<number[]>([]);
  const version = Constants.expoConfig?.version ?? '1.0.0';

  useEffect(() => {
    AsyncStorage.getItem(DEV_OPTIONS_KEY)
      .then((value) => setDevOptions(value === 'on'))
      .catch(() => {});
  }, []);

  function confirmLogOut() {
    Alert.alert(t.settings.logOutConfirmTitle, t.settings.logOutConfirmBody, [
      { text: t.feedback.cancel, style: 'cancel' },
      { text: t.settings.logOut, style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  function onVersionPress() {
    if (devOptions) return;
    const now = Date.now();
    versionTaps.current = [...versionTaps.current.filter((at) => now - at < TAP_WINDOW_MS), now];
    if (versionTaps.current.length >= UNLOCK_TAPS) {
      versionTaps.current = [];
      setDevOptions(true);
      void AsyncStorage.setItem(DEV_OPTIONS_KEY, 'on');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }

  function hideDevOptions() {
    setDevOptions(false);
    void AsyncStorage.removeItem(DEV_OPTIONS_KEY);
  }

  const sensitivityText = {
    more: [t.settings.sensitivityMore, t.settings.sensitivityMoreHint],
    balanced: [t.settings.sensitivityBalanced, t.settings.sensitivityBalancedHint],
    fewer: [t.settings.sensitivityFewer, t.settings.sensitivityFewerHint],
  } as const;

  const priorityLabel: Record<Priority, string> = {
    urgent: t.settings.priorityUrgent,
    important: t.settings.priorityImportant,
    info: t.settings.priorityQuiet,
    none: '',
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <AppText variant="title">{t.tabs.settings}</AppText>

      <ListGroup title={t.settings.alerts}>
        <ToggleRow
          label={t.settings.vibration}
          description={t.settings.vibrationHint}
          value={settings.vibration}
          onValueChange={(vibration) => update({ vibration })}
        />
      </ListGroup>

      <ListGroup title={t.settings.hearingTitle}>
        <ToggleRow
          label={t.settings.soundAlerts}
          description={t.settings.soundAlertsHint}
          value={settings.soundAlerts}
          onValueChange={(soundAlerts) => update({ soundAlerts })}
        />
        <ToggleRow
          label={t.settings.voiceAlerts}
          description={t.settings.voiceAlertsHint}
          value={settings.voiceAlerts}
          onValueChange={(voiceAlerts) => update({ voiceAlerts })}
        />
      </ListGroup>

      <ListGroup title={t.settings.sensitivity} footer={t.settings.sensitivityHint}>
        {SENSITIVITY_LEVELS.map((level) => {
          const [label, hint] = sensitivityText[level.key];
          return (
            <RadioRow
              key={level.key}
              label={label}
              description={hint(formatPercent(level.threshold, language))}
              selected={settings.threshold === level.threshold}
              onPress={() => update({ threshold: level.threshold })}
            />
          );
        })}
      </ListGroup>

      <ListGroup title={t.settings.soundsTitle}>
        {ALERTABLE_CLASSES.map((sound) => {
          const priority = effectivePriority(settings, sound);
          const on = isSoundEnabled(settings, sound.key);
          return (
            <ListRow
              key={sound.key}
              title={t.sounds[sound.key]}
              value={on ? priorityLabel[priority] : t.settings.off}
              icon={sound.icon}
              iconColor={priorityInk(on ? priority : 'none', scheme)}
              iconBackground={priorityTint(on ? priority : 'none', scheme)}
              onPress={() => router.push({ pathname: '/sound/[key]', params: { key: sound.key } })}
            />
          );
        })}
      </ListGroup>

      <ListGroup footer={t.emergency.explain}>
        <ListRow
          title={t.settings.emergencyTitle}
          value={settings.emergencyContact?.name ?? t.settings.notSet}
          icon="message"
          onPress={() => router.push('/emergency-contact')}
        />
      </ListGroup>

      <ListGroup title={t.settings.appearance}>
        {THEME_CHOICES.map((choice) => (
          <RadioRow
            key={choice}
            label={
              choice === 'system'
                ? t.settings.appearanceSystem
                : choice === 'light'
                  ? t.settings.appearanceLight
                  : t.settings.appearanceDark
            }
            selected={settings.theme === choice}
            onPress={() => update({ theme: choice })}
          />
        ))}
      </ListGroup>

      <ListGroup title={t.settings.language}>
        <RadioRow
          label={t.settings.phoneLanguage(LANGUAGE_NAMES[deviceLanguage])}
          selected={followsDevice}
          onPress={() => void setLanguage(null)}
        />
        {LANGUAGES.map((lang) => (
          <RadioRow
            key={lang}
            label={LANGUAGE_NAMES[lang]}
            selected={!followsDevice && language === lang}
            onPress={() => void setLanguage(lang)}
          />
        ))}
      </ListGroup>

      <ListGroup title={t.settings.account}>
        <ListRow title={t.settings.signedInAs} subtitle={session?.user.email} />
        <ListRow title={t.settings.logOut} destructive showChevron={false} onPress={confirmLogOut} />
      </ListGroup>

      <ListGroup title={t.settings.about}>
        <View style={styles.about}>
          <AppText>{t.settings.madeBy}</AppText>
          <AppText weight="bold">{t.settings.privacyTitle}</AppText>
          <AppText variant="caption" muted>
            {t.settings.privacyBody}
          </AppText>
          <Pressable onPress={onVersionPress} style={styles.version} hitSlop={8}>
            <AppText variant="caption" muted>
              {t.settings.version(version)}
            </AppText>
          </Pressable>
        </View>
      </ListGroup>

      {devOptions ? (
        <ListGroup title={t.settings.developerOptions} footer={t.settings.simulateHint}>
          {ALERTABLE_CLASSES.map((sound) => (
            <ListRow
              key={sound.key}
              title={`${t.settings.simulateSound}: ${t.sounds[sound.key]}`}
              icon={sound.icon}
              showChevron={false}
              onPress={() => simulate(sound.key)}
            />
          ))}
          <ListRow title={t.settings.showOnboarding} onPress={() => update({ onboardingComplete: false })} />
          <ListRow title={t.settings.hideDeveloperOptions} onPress={hideDevOptions} />
        </ListGroup>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  about: { gap: Spacing.xs, paddingVertical: Spacing.md },
  version: { paddingTop: Spacing.sm },
});
