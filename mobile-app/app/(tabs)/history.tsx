import { useNetInfo } from '@react-native-community/netinfo';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { DayStrip } from '@/components/history/DayStrip';
import { DetectionRow } from '@/components/history/DetectionRow';
import { Icon } from '@/components/icons/Icon';
import { LabelPicker } from '@/components/LabelPicker';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { getSoundClass } from '@/config/soundClasses';
import { Spacing, type Priority } from '@/config/theme';
import { formatTime } from '@/i18n/format';
import { useDetections } from '@/hooks/useDetections';
import { useI18n } from '@/hooks/useI18n';
import { useNow } from '@/hooks/useNow';
import { useSettings } from '@/hooks/useSettings';
import { useTheme } from '@/hooks/useTheme';
import { effectivePriority } from '@/services/alertRules';
import type { Detection } from '@/services/api';
import { dayStripMarks, groupByDay, historySummary } from '@/services/historyView';

export default function HistoryScreen() {
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const now = useNow();
  const { settings } = useSettings();
  const priorityOf = (label: string): Priority => {
    const sound = getSoundClass(label);
    return sound ? effectivePriority(settings, sound) : 'none';
  };
  const { items, loaded, loading, refreshing, loadError, feedbackError, refresh, retry, giveFeedback } =
    useDetections();
  const [selected, setSelected] = useState<Detection | null>(null);
  const [picking, setPicking] = useState(false);
  const network = useNetInfo();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  const loadErrorText = offline ? t.authErrors.network : t.history.loadError;

  const number = (n: number) => new Intl.NumberFormat(language).format(n);
  const summary = historySummary(items, now, priorityOf);
  const summaryText = t.history.summary(summary.today, summary.urgentToday, number);
  const marks = dayStripMarks(items, now, priorityOf);
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);

  const sections = groupByDay(items, now).map((group) => ({
    key: group.key,
    title:
      group.key === 'today'
        ? t.history.today
        : group.key === 'yesterday'
          ? t.history.yesterday
          : new Date(`${group.key}T12:00:00`).toLocaleDateString(language, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            }),
    data: group.items,
  }));

  function closeSheet() {
    setSelected(null);
    setPicking(false);
  }

  function answer(isCorrect: boolean, correctLabel: string | null) {
    if (!selected) return;
    if (isCorrect) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    void giveFeedback(selected.id, { isCorrect, correctLabel });
    closeSheet();
  }

  if (!loaded) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.center, { backgroundColor: colors.background }]}>
        {loading ? (
          <ActivityIndicator size="large" color={colors.accent} />
        ) : loadError ? (
          <View style={styles.errorBox}>
            <Notice tone="error" message={loadErrorText} />
            <AppButton label={t.history.retry} onPress={() => void retry()} />
          </View>
        ) : null}
      </SafeAreaView>
    );
  }

  const selectedSound = selected ? getSoundClass(selected.label) : undefined;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, items.length === 0 && styles.grow]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.accent}
            colors={[colors.accent]}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText variant="title">{t.tabs.history}</AppText>
            {items.length > 0 ? <AppText muted>{summaryText}</AppText> : null}
            {marks.length > 0 ? (
              <DayStrip
                marks={marks}
                startLabel={formatTime(midnight.toISOString(), language)}
                endLabel={t.history.stripNow}
                accessibilityLabel={summaryText}
              />
            ) : null}
            {loadError ? <Notice tone="error" message={loadErrorText} /> : null}
            {feedbackError ? <Notice tone="error" message={t.history.feedbackError} /> : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <AppText variant="caption" weight="bold" muted role="heading" style={styles.sectionTitle}>
            {section.title}
          </AppText>
        )}
        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.hairline }]} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Icon name="history" size={64} color={colors.textMuted} strokeWidth={1.6} />
            <AppText variant="large" weight="heavy" center>
              {t.history.emptyTitle}
            </AppText>
            <AppText muted center>
              {t.history.emptyBody}
            </AppText>
          </View>
        }
        renderItem={({ item }) => (
          <DetectionRow item={item} priority={priorityOf(item.label)} onPress={() => setSelected(item)} />
        )}
      />

      <Sheet
        visible={selected !== null}
        onClose={closeSheet}
        title={selectedSound ? t.sounds[selectedSound.key] : t.history.unknownSound}>
        {picking && selected ? (
          <LabelPicker exclude={selected.label} onCancel={() => setPicking(false)} onPick={(key) => answer(false, key)} />
        ) : selected ? (
          <View style={styles.sheetBody}>
            <AppText muted>{formatTime(selected.createdAt, language)}</AppText>
            <AppText variant="large" weight="bold">
              {t.history.wasThisRight}
            </AppText>
            <AppButton label={t.history.yes} icon="check" onPress={() => answer(true, null)} />
            <AppButton label={t.history.noSomethingElse} variant="secondary" onPress={() => setPicking(true)} />
            <AppButton label={t.history.couldntCheck} variant="plain" onPress={closeSheet} />
          </View>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  errorBox: { alignSelf: 'stretch', gap: Spacing.md },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl },
  header: { gap: Spacing.sm, paddingTop: Spacing.md, paddingBottom: Spacing.sm },
  sectionTitle: { marginTop: Spacing.lg, marginBottom: Spacing.xs },
  separator: { height: 1, marginStart: 40 + Spacing.md },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, paddingVertical: Spacing.xxl },
  sheetBody: { gap: Spacing.md },
});
