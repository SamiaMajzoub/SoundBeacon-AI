import * as Haptics from 'expo-haptics';
import { Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { ListeningEar } from '@/components/beacon/ListeningEar';
import { RippleField } from '@/components/beacon/RippleField';
import { priorityInk } from '@/components/history/priorityInk';
import { StatusLine } from '@/components/home/StatusLine';
import { Logo } from '@/components/Logo';
import { Spacing } from '@/config/theme';
import { formatAgo } from '@/i18n/format';
import { useI18n } from '@/hooks/useI18n';
import { useListening } from '@/hooks/useListening';
import { useNow } from '@/hooks/useNow';
import { useTheme } from '@/hooks/useTheme';

const BEACON_SIZE = 172;
const POND_MAX = 340;

export default function HomeScreen() {
  const { t, language } = useI18n();
  const { status, permission, error, level, lastAlert, recentAlert, start, stop } = useListening();
  const now = useNow();
  const { colors, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const pondSize = Math.min(width - Spacing.lg * 2, POND_MAX);
  const listening = status === 'listening';
  const starting = status === 'starting';
  const recentColor = recentAlert ? priorityInk(recentAlert.priority, scheme) : null;
  const warningColor = priorityInk('important', scheme);

  const title = starting ? t.home.starting : listening ? t.home.listening : t.home.notListening;

  function toggleListening() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (listening) stop();
    else void start();
  }

  const statusLine = (() => {
    if (permission === 'denied') {
      return {
        icon: 'warning' as const,
        iconColor: warningColor,
        title: t.home.micDeniedTitle,
        subtitle: t.home.micDeniedBody,
        action: { label: t.home.openSettings, onPress: () => void Linking.openSettings() },
      };
    }
    if (error) {
      const titles = {
        micError: t.home.micErrorTitle,
        serverError: t.home.serverErrorTitle,
        offline: t.home.offlineTitle,
      };
      return { icon: 'warning' as const, iconColor: warningColor, title: titles[error], subtitle: t.home[error] };
    }
    if (recentAlert && recentColor) {
      return {
        icon: recentAlert.sound.icon,
        iconColor: colors.background,
        iconBackground: recentColor,
        title: t.sounds[recentAlert.sound.key],
        titleColor: recentColor,
        subtitle: t.common.justNow,
      };
    }
    if (listening) {
      return { icon: 'ear' as const, title: t.home.allQuiet, subtitle: t.home.nothingImportant };
    }
    if (lastAlert) {
      return {
        icon: lastAlert.sound.icon,
        title: t.sounds[lastAlert.sound.key],
        subtitle: t.home.lastSoundAgo(formatAgo(lastAlert.createdAt, now, t, language)),
      };
    }
    return { icon: 'ear' as const, title: t.home.noSoundsYet, subtitle: t.home.noSoundsYetBody };
  })();

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} bounces={false}>
          <Logo height={30} style={styles.logo} />

          <View style={styles.middle}>
            <View style={styles.heading} accessibilityLiveRegion="polite">
              <AppText variant="title" center>
                {title}
              </AppText>
              <AppText muted center>
                {listening ? t.home.tapToStop : t.home.tapToStart}
              </AppText>
            </View>

            <View style={{ height: pondSize }}>
              <RippleField level={level} active={listening} color={recentColor ?? colors.accent} coreSize={BEACON_SIZE}>
                <Pressable
                  role="button"
                  accessibilityLabel={listening ? t.home.stopListening : t.home.startListening}
                  accessibilityHint={listening ? t.home.tapToStop : t.home.tapToStart}
                  accessibilityState={{ disabled: starting, busy: starting }}
                  disabled={starting}
                  onPress={toggleListening}
                  hitSlop={12}
                  style={({ pressed }) => [
                    styles.beacon,
                    { backgroundColor: recentColor ?? (listening ? colors.accent : colors.hairline) },
                    { transform: [{ scale: pressed ? 0.95 : 1 }], opacity: starting ? 0.7 : 1 },
                  ]}>
                  <ListeningEar
                    level={level}
                    active={listening}
                    icon={recentAlert ? recentAlert.sound.icon : 'ear'}
                    size={62}
                    color={recentColor ? colors.background : listening ? colors.onAccent : colors.accent}
                  />
                </Pressable>
              </RippleField>
            </View>
          </View>

          <StatusLine
            icon={statusLine.icon}
            iconColor={statusLine.iconColor ?? colors.text}
            iconBackground={statusLine.iconBackground ?? colors.hairline}
            title={statusLine.title}
            titleColor={statusLine.titleColor}
            subtitle={statusLine.subtitle}
            action={statusLine.action}
            centered
          />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
    gap: Spacing.md,
  },
  logo: { alignSelf: 'center', marginBottom: Spacing.xs },
  middle: { flex: 1, justifyContent: 'center', gap: Spacing.sm },
  heading: { gap: Spacing.xs, paddingHorizontal: Spacing.sm },
  beacon: {
    width: BEACON_SIZE,
    height: BEACON_SIZE,
    borderRadius: BEACON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
