import { View } from 'react-native';

import { Icon, type IconName } from '@/components/icons/Icon';

type Props = {
  name: IconName;
  color: string;
  background: string;
  size?: number;
};

export function IconDisc({ name, color, background, size = 46 }: Props) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={name} color={color} size={Math.round(size * 0.52)} />
    </View>
  );
}
