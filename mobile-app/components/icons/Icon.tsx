import Svg, { Path } from 'react-native-svg';

import { ICON_PATHS, type IconName } from '@/components/icons/paths';
import { useI18n } from '@/hooks/useI18n';

export type { IconName } from '@/components/icons/paths';

type Props = {
  name: IconName;
  color: string;
  size?: number;
  strokeWidth?: number;
};

export function Icon({ name, color, size = 24, strokeWidth = 2 }: Props) {
  const { direction } = useI18n();
  const flip = name === 'chevron' && direction === 'rtl';

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {ICON_PATHS[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}
