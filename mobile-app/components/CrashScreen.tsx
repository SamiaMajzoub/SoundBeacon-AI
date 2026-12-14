import type { ErrorBoundaryProps } from 'expo-router';
import { getLocales } from 'expo-localization';
import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ICON_PATHS } from '@/components/icons/paths';
import { Colors, FontSize, MinTouchSize, Radius, Spacing } from '@/config/theme';
import { pickDeviceLanguage, translations } from '@/i18n';

// No providers here on purpose, one of them may be what crashed.
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const colors = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const t = translations[pickDeviceLanguage(getLocales())].errorScreen;
  if (__DEV__) console.error('[crash]', error);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}>
      <View style={styles.center}>
        {/* not <Icon>, it needs the language provider */}
        <Svg width={72} height={72} viewBox="0 0 24 24" fill="none" stroke={colors.danger} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          {ICON_PATHS.warning.map((d) => (
            <Path key={d} d={d} />
          ))}
        </Svg>
        <Text role="heading" style={[styles.title, { color: colors.text }]}>
          {t.title}
        </Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>{t.body}</Text>
        <Pressable
          role="button"
          accessibilityLabel={t.retry}
          onPress={() => void retry()}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.primary, opacity: pressed ? 0.75 : 1 },
          ]}>
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{t.retry}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: Spacing.lg },
  center: { alignItems: 'center', gap: Spacing.md },
  title: { fontSize: FontSize.title, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: FontSize.large, textAlign: 'center', lineHeight: FontSize.large * 1.3 },
  button: {
    alignSelf: 'stretch',
    minHeight: MinTouchSize,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
  },
  buttonText: { fontSize: FontSize.large, fontWeight: '700' },
});
