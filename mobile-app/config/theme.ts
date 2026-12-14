// All text/background pairs must pass WCAG AA (tests/theme.test.ts).

export type ColorScheme = 'light' | 'dark';

export type ThemeColors = {
  background: string;
  surface: string;
  border: string;
  hairline: string;
  text: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  primary: string;
  onPrimary: string;
  success: string;
  onSuccess: string;
  danger: string;
  onDanger: string;
};

export const Brand = {
  logoBlue: '#1649D2',
  blue: '#3A5FCF',
  mist: '#A9C1F6',
} as const;

export const Night = {
  background: '#131B2B',
  raised: '#1C2638',
  text: '#EEF1F7',
  muted: '#A2ABBD',
  hairline: '#273248',
  signal: Brand.mist,
  onSignal: '#131B2B',
} as const;

export const Colors: Record<ColorScheme, ThemeColors> = {
  light: {
    background: '#F4F6FA',
    surface: '#FFFFFF',
    border: '#8A91A0',
    hairline: '#E2E6EE',
    text: '#1A2234',
    textMuted: '#5D6578',
    accent: Brand.blue,
    onAccent: '#FFFFFF',
    primary: Brand.blue,
    onPrimary: '#FFFFFF',
    success: '#1E7B45',
    onSuccess: '#FFFFFF',
    danger: '#B4231B',
    onDanger: '#FFFFFF',
  },
  dark: {
    background: Night.background,
    surface: Night.raised,
    border: '#6A7590',
    hairline: Night.hairline,
    text: Night.text,
    textMuted: Night.muted,
    accent: Brand.mist,
    onAccent: Night.background,
    primary: Brand.mist,
    onPrimary: Night.background,
    success: '#7FD9A4',
    onSuccess: Night.background,
    danger: '#FF8A80',
    onDanger: Night.background,
  },
};

export type Priority = 'urgent' | 'important' | 'info' | 'none';

export const PriorityColors: Record<Priority, { background: string; foreground: string }> = {
  urgent: { background: '#B4231B', foreground: '#FFFFFF' },
  important: { background: '#F57C00', foreground: '#000000' },
  info: { background: Brand.blue, foreground: '#FFFFFF' },
  none: { background: '#4B5563', foreground: '#FFFFFF' },
};

export const PrioritySignal: Record<Priority, string> = {
  urgent: '#FF7A6E',
  important: '#FFB454',
  info: Brand.mist,
  none: Night.muted,
};

// 2 flashes per second, under the 3/s photosensitive epilepsy limit
export const URGENT_FLASH_COLOR = '#4A0E0A';
export const URGENT_FLASH_HALF_CYCLE_MS = 250;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const FontSize = {
  caption: 15,
  body: 18,
  large: 22,
  title: 30,
  display: 44,
} as const;

export const Radius = {
  sm: 8,
  row: 12,
  md: 12,
  button: 16,
  sheet: 22,
  lg: 24,
  pill: 999,
} as const;

export const MinTouchSize = 56;
