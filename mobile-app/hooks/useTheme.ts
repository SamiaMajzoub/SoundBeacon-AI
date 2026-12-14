import { useColorScheme } from 'react-native';

import { Colors, type ColorScheme, type ThemeColors } from '@/config/theme';

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, colors: Colors[scheme] };
}
