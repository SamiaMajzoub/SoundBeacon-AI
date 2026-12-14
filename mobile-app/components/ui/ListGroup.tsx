import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Radius, Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  title?: string;
  footer?: string;
  children: ReactNode;
};

export function ListGroup({ title, footer, children }: Props) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);

  return (
    <View style={styles.wrapper}>
      {title ? (
        <AppText variant="caption" weight="bold" muted role="heading" style={styles.title}>
          {title}
        </AppText>
      ) : null}
      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 ? <View style={[styles.line, { backgroundColor: colors.hairline }]} /> : null}
            <View style={styles.row}>{row}</View>
          </Fragment>
        ))}
      </View>
      {footer ? (
        <AppText variant="caption" muted style={styles.title}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.sm },
  title: { paddingHorizontal: Spacing.md },
  group: { borderRadius: Radius.row, overflow: 'hidden' },
  row: { paddingHorizontal: Spacing.md },
  line: { height: 1, marginStart: Spacing.md },
});
