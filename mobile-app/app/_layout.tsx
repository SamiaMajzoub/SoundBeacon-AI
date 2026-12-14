import {
  DarkTheme,
  DefaultTheme,
  LocaleProvider,
  Stack,
  ThemeProvider,
  type Theme,
} from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance, StyleSheet, View } from 'react-native';

import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { I18nProvider, useI18n } from '@/hooks/useI18n';
import { ListeningProvider } from '@/hooks/useListening';
import { SettingsProvider, useSettings } from '@/hooks/useSettings';
import { useTheme } from '@/hooks/useTheme';
import { toColorSchemeOverride } from '@/config/appearance';
import { fontFamilyFor, FONT_ASSETS } from '@/config/typography';

export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  return (
    <I18nProvider>
      <AuthProvider>
        <SettingsProvider>
          <RootNavigator />
        </SettingsProvider>
      </AuthProvider>
    </I18nProvider>
  );
}

function RootNavigator() {
  const { scheme, colors } = useTheme();
  const { status } = useAuth();
  const { ready, direction, t, language } = useI18n();
  const { settings, ready: settingsReady } = useSettings();
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const loading =
    status === 'loading' || !ready || !settingsReady || (!fontsLoaded && !fontError);
  const signedIn = status === 'signedIn';
  const onboarded = settings.onboardingComplete;

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  useEffect(() => {
    if (settingsReady) Appearance.setColorScheme(toColorSchemeOverride(settings.theme));
  }, [settings.theme, settingsReady]);

  // otherwise white strips show behind the system bars in dark mode
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme: Theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
    },
  };

  const heavyFont = fontFamilyFor('heavy', language);
  const detailHeader = {
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.accent,
    headerTitleStyle: heavyFont ? { fontFamily: heavyFont, color: colors.text } : { fontWeight: '800' as const, color: colors.text },
    headerBackButtonDisplayMode: 'minimal' as const,
  };

  // wait for the font: Android measures text once, so the fallback font would cut text off
  if (!fontsLoaded && !fontError) return null;

  return (
    <LocaleProvider direction={direction}>
      <View style={[styles.root, { direction }]}>
        <ThemeProvider value={navigationTheme}>
          <ListeningProvider>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            {/* explicit 'card' so screens don't inherit the alert's modal style */}
            <Stack screenOptions={{ headerShown: false, presentation: 'card' }}>
              <Stack.Protected guard={signedIn && onboarded}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                  name="alert"
                  options={{
                    presentation: 'fullScreenModal',
                    animation: 'fade',
                    // no swipe to dismiss
                    gestureEnabled: false,
                  }}
                />
                <Stack.Screen name="sound/[key]" options={detailHeader} />
                <Stack.Screen
                  name="emergency-contact"
                  options={{ ...detailHeader, title: t.settings.emergencyTitle }}
                />
              </Stack.Protected>
              <Stack.Protected guard={signedIn && !onboarded}>
                <Stack.Screen name="onboarding" />
              </Stack.Protected>
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="(auth)/login" />
              </Stack.Protected>
            </Stack>
          </ListeningProvider>
        </ThemeProvider>
      </View>
    </LocaleProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
