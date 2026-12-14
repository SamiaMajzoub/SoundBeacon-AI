import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BACKGROUND_CLASS } from '@/config/soundClasses';
import { useListening } from '@/hooks/useListening';
import { useSettings } from '@/hooks/useSettings';
import {
  api,
  submitFeedback,
  withPendingFeedback,
  type Detection,
  type Feedback,
} from '@/services/api';
import { mergeRepeats } from '@/services/historyView';

type LoadMode = 'initial' | 'refresh' | 'silent';

export function useDetections() {
  const { settings } = useSettings();
  const { lastAlert } = useListening();
  const [items, setItems] = useState<Detection[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [feedbackError, setFeedbackError] = useState(false);
  const loadedRef = useRef(false);

  const load = useCallback(async (mode: LoadMode) => {
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'initial') setLoading(true);
    try {
      // Answers saved while offline are not on the server yet: show them anyway.
      const data = await withPendingFeedback(await api.getDetections());
      data.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // newest first
      setItems(data);
      setLoadError(false);
      loadedRef.current = true;
      setLoaded(true);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(loadedRef.current ? 'silent' : 'initial');
    }, [load]),
  );

  const lastAlertId = lastAlert?.id;
  useEffect(() => {
    if (lastAlertId && loadedRef.current) void load('silent');
  }, [lastAlertId, load]);

  async function giveFeedback(id: string, feedback: Feedback) {
    const before = items;
    setFeedbackError(false);
    setItems((list) =>
      list.map((d) =>
        d.id === id
          ? { ...d, isCorrect: feedback.isCorrect, correctLabel: feedback.correctLabel }
          : d,
      ),
    );
    try {
      await submitFeedback(id, feedback);
    } catch {
      setItems(before);
      setFeedbackError(true);
    }
  }

  // Show what would have alerted at the current sensitivity, never background noise.
  // One long sound is saved as several clips: show it once.
  const visible = mergeRepeats(
    items.filter((d) => d.label !== BACKGROUND_CLASS && d.confidence >= settings.threshold),
  );

  return {
    items: visible,
    loaded,
    loading,
    refreshing,
    loadError,
    feedbackError,
    refresh: () => load('refresh'),
    retry: () => load('initial'),
    giveFeedback,
  };
}
