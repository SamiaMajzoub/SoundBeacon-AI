import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

const LOGO = require('@/assets/brand/logo.png');
const LOGO_WHITE = require('@/assets/brand/logo-white.png');
const ASPECT_RATIO = 1459 / 298; // width / height of the logo files

type Props = {
  height: number;
  variant?: 'auto' | 'white';
  style?: StyleProp<ImageStyle>;
};

export function Logo({ height, variant = 'auto', style }: Props) {
  const { scheme } = useTheme();
  const white = variant === 'white' || scheme === 'dark';
  return (
    <Image
      source={white ? LOGO_WHITE : LOGO}
      style={[{ height, width: height * ASPECT_RATIO }, style]}
      resizeMode="contain"
      accessible
      accessibilityRole="image"
      accessibilityLabel="SoundBeacon"
    />
  );
}
