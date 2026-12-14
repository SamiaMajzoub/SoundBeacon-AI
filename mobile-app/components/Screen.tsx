import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { Spacing } from '@/config/theme';
import { useTheme } from '@/hooks/useTheme';

type Props = {
  children: ReactNode;
  edges?: Edge[];
  centered?: boolean;
  avoidKeyboard?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
};

export function Screen({
  children,
  edges = ['left', 'right'],
  centered,
  avoidKeyboard,
  contentStyle,
}: Props) {
  const { colors } = useTheme();

  const content = (
    <ScrollView
      contentContainerStyle={[styles.content, centered && styles.centered, contentStyle]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.background }]}>
      {avoidKeyboard ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  centered: { justifyContent: 'center' },
});
