import { Tabs } from 'expo-router/js-tabs';
import { Text, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icons/Icon';
import { FontSize } from '@/config/theme';
import { fontFamilyFor, SYSTEM_WEIGHTS } from '@/config/typography';
import { useI18n } from '@/hooks/useI18n';
import { useTheme } from '@/hooks/useTheme';

const TAB_BAR_HEIGHT = 68;

function tabIcon(name: IconName) {
  function TabBarIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon name={name} size={26} color={color as string} strokeWidth={focused ? 2.4 : 1.8} />;
  }
  return TabBarIcon;
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const insets = useSafeAreaInsets();
  const labelFont = fontFamilyFor('bold', language);

  const tabLabel = (text: string) => {
    function TabBarLabel({ color }: { color: ColorValue }) {
      return (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.25}
          style={[
            { color: color as string, fontSize: 13 },
            labelFont ? { fontFamily: labelFont } : { fontWeight: SYSTEM_WEIGHTS.bold },
          ]}>
          {text}
        </Text>
      );
    }
    return TabBarLabel;
  };

  const barLayout = {
    height: TAB_BAR_HEIGHT + insets.bottom,
    paddingTop: 6,
    paddingBottom: insets.bottom + 6,
    borderTopWidth: 1,
  };

  return (
    <Tabs
      screenOptions={{
        headerTitleStyle: {
          fontSize: FontSize.large,
          ...(fontFamilyFor('heavy', language) ? { fontFamily: fontFamilyFor('heavy', language) } : { fontWeight: '800' }),
        },
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { ...barLayout, backgroundColor: colors.surface, borderTopColor: colors.hairline },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: t.common.appName,
          headerShown: false,
          tabBarLabel: tabLabel(t.tabs.home),
          tabBarIcon: tabIcon('ear'),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t.tabs.history,
          headerShown: false,
          tabBarLabel: tabLabel(t.tabs.history),
          tabBarIcon: tabIcon('history'),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t.tabs.settings,
          headerShown: false,
          tabBarLabel: tabLabel(t.tabs.settings),
          tabBarIcon: tabIcon('settings'),
        }}
      />
    </Tabs>
  );
}
