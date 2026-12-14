import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import {
  Alert,
  Animated,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { AlertRings } from '@/components/beacon/AlertRings';
import { Icon } from '@/components/icons/Icon';
import {
  PriorityColors,
  Spacing,
  URGENT_FLASH_COLOR,
  URGENT_FLASH_HALF_CYCLE_MS,
} from '@/config/theme';
import { formatTime } from '@/i18n/format';
import { useI18n } from '@/hooks/useI18n';
import { useListening } from '@/hooks/useListening';
import { useSettings } from '@/hooks/useSettings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTheme } from '@/hooks/useTheme';
import { buildEmergencyMessage, currentMapsUrl, sendEmergencyText } from '@/services/emergencyText';

const BEACON_SIZE = 96;

export default function AlertScreen() {
  const { t, language } = useI18n();
  const { currentAlert, onAlertClosed, acknowledgeAlert } = useListening();
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const { settings } = useSettings();
  const contact = settings.emergencyContact;
  const [texting, setTexting] = useState(false);
  // SafeAreaView in an iOS fullScreenModal sometimes misses the bottom inset
  const insets = useSafeAreaInsets();

  // stop vibration and sound however the alert is closed
  useEffect(() => () => onAlertClosed(), [onAlertClosed]);

  const reduceMotion = useReduceMotion();
  // state, not a ref (the React Compiler doesn't allow reading refs in render)
  const [flash] = useState(() => new Animated.Value(0));
  const isUrgent = currentAlert?.priority === 'urgent';
  useEffect(() => {
    if (!isUrgent || reduceMotion) {
      flash.setValue(0);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: URGENT_FLASH_HALF_CYCLE_MS, useNativeDriver: false }),
        Animated.timing(flash, { toValue: 0, duration: URGENT_FLASH_HALF_CYCLE_MS, useNativeDriver: false }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [isUrgent, reduceMotion, flash]);

  const fill = currentAlert ? PriorityColors[currentAlert.priority].background : null;
  useEffect(() => {
    if (!fill) return;
    void SystemUI.setBackgroundColorAsync(fill).catch(() => {});
    return () => void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [fill, colors.background]);

  if (!currentAlert) return <Redirect href="/" />;

  const { sound } = currentAlert;
  const { background, foreground } = PriorityColors[currentAlert.priority];
  const solid = { background: foreground, foreground: background };
  const outline = { background: 'transparent', foreground, border: foreground };
  const close = () => router.back();
  const ringSize = Math.min(width - Spacing.lg * 2, 280);

  async function textContact() {
    if (!contact || !currentAlert) return;
    acknowledgeAlert(); // stop vibration and sound while the user writes
    setTexting(true);
    try {
      const mapsLink = contact.includeLocation ? await currentMapsUrl() : undefined;
      const message = buildEmergencyMessage(
        { sound: t.sounds[sound.key], time: formatTime(currentAlert.createdAt, language), mapsUrl: mapsLink },
        t,
      );
      const result = await sendEmergencyText(contact, message).catch(() => 'unavailable' as const);
      if (result === 'unavailable') Alert.alert(t.emergency.smsUnavailable);
    } finally {
      setTexting(false);
    }
  }

  const backgroundColor = isUrgent
    ? flash.interpolate({ inputRange: [0, 1], outputRange: [background, URGENT_FLASH_COLOR] })
    : background;

  return (
    <Animated.View style={[styles.container, { backgroundColor }]}>
      <StatusBar style={foreground === '#FFFFFF' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.lg,
            paddingBottom: insets.bottom + Spacing.lg,
            paddingLeft: insets.left + Spacing.lg,
            paddingRight: insets.right + Spacing.lg,
          },
        ]}>
        <View style={styles.main} role="alert" accessibilityLiveRegion="assertive">
          <AppText variant="large" weight="heavy" center color={foreground}>
            {t.priority[currentAlert.priority]}
          </AppText>
          <AlertRings
            pattern={sound.vibration}
            color={foreground}
            size={ringSize}
            coreSize={BEACON_SIZE}
            playing>
            <View style={[styles.beacon, { backgroundColor: foreground }]}>
              <Icon name={sound.icon} size={46} color={background} strokeWidth={1.9} />
            </View>
          </AlertRings>
          <AppText variant="display" weight="heavy" center color={foreground} maxFontSizeMultiplier={1.4}>
            {t.sounds[sound.key]}
          </AppText>
          <AppText variant="large" center color={foreground}>
            {t.alert.heardAt(formatTime(currentAlert.createdAt, language))}
          </AppText>
        </View>

        <View style={styles.actions}>
          <AppButton label={t.alert.gotIt} tone={solid} onPress={close} />
          {currentAlert.priority === 'urgent' && contact ? (
            <AppButton
              label={t.emergency.textButton(contact.name)}
              icon="message"
              tone={outline}
              loading={texting}
              onPress={() => void textContact()}
            />
          ) : null}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: Spacing.lg },
  main: { alignItems: 'center', gap: Spacing.sm, flexGrow: 1, justifyContent: 'center' },
  beacon: {
    width: BEACON_SIZE,
    height: BEACON_SIZE,
    borderRadius: BEACON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { gap: Spacing.sm },
});
