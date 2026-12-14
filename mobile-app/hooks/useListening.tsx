import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  useAudioStream,
  type AudioStreamBuffer,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';

import { levelFromDb } from '@/components/beacon/rippleMath';
import { getSoundClass, PRIORITY_RANK, type KnownSoundClass, type SoundClassKey } from '@/config/soundClasses';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useSettings } from '@/hooks/useSettings';
import { decideAlert, effectivePriority } from '@/services/alertRules';
import { overlapsAlertAudio, playAlertAudio, stopAlertAudio } from '@/services/alertAudio';
import { api, syncPendingFeedback, type Prediction } from '@/services/api';
import { setAudioMode } from '@/services/audioSession';
import { createRunGuard } from '@/services/runGuard';
import { clipAction, samplesDb } from '@/services/clipLevel';
import { mockApi } from '@/services/mockApi';
import {
  dismissListeningPaused,
  ensureNotificationPermission,
  notifyDetection,
  notifyListeningPaused,
} from '@/services/notifications';
import { stopVibration, vibratePattern } from '@/services/vibration';
import { formatPercent } from '@/i18n/format';

// models use 3 s windows at 16 kHz; recording starts a bit late, so record 3.1 s
const CLIP_MS = 3100;
const MAX_PENDING_PREDICTIONS = 3;
const FAILURES_BEFORE_ERROR = 3;
const URGENT_REPEAT_MS = 5000;
const RECENT_ALERT_MS = 3000;
const KEEP_AWAKE_TAG = 'soundbeacon-listening';
const MAX_LOOP_RECOVERIES = 3;

export type ListeningStatus = 'idle' | 'starting' | 'listening';
export type MicPermission = 'unknown' | 'granted' | 'denied';
export type ListeningError = 'micError' | 'serverError' | 'offline';

export type Alert = Prediction & { sound: KnownSoundClass };

type ListeningContextValue = {
  status: ListeningStatus;
  permission: MicPermission;
  error: ListeningError | null;
  level: number;
  lastAlert: Alert | null;
  recentAlert: Alert | null;
  currentAlert: Alert | null;
  start: () => Promise<void>;
  stop: () => void;
  simulate: (key: SoundClassKey) => void;
  onAlertClosed: () => void;
  acknowledgeAlert: () => void;
};

const ListeningContext = createContext<ListeningContextValue | null>(null);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function bufferDb(buffer: AudioStreamBuffer): number | null {
  const samples = new Int16Array(buffer.data);
  return samples.length === 0 ? null : samplesDb(samples);
}

function deleteClip(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Already gone or not deletable: the OS clears the cache folder eventually.
  }
}

export function ListeningProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const { settings } = useSettings();
  const { t, language } = useI18n();
  // refs so timers and the recording loop see the latest values
  const prefsRef = useRef({ settings, t, language });
  prefsRef.current = { settings, t, language };
  const [status, setStatus] = useState<ListeningStatus>('idle');
  const [permission, setPermission] = useState<MicPermission>('unknown');
  const [error, setError] = useState<ListeningError | null>(null);
  const [level, setLevel] = useState(0);
  const [lastAlert, setLastAlert] = useState<Alert | null>(null);
  const [recentAlert, setRecentAlert] = useState<Alert | null>(null);
  const recentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [currentAlert, setCurrentAlert] = useState<Alert | null>(null);

  const runningRef = useRef(false);
  const loopGuardRef = useRef(createRunGuard());
  const sessionRef = useRef(0);
  const resumeOnForegroundRef = useRef(false);
  const pendingRef = useRef(0);
  const failuresRef = useRef(0);
  const lastAlertAtRef = useRef<Partial<Record<string, number>>>({});
  const currentAlertRef = useRef<Alert | null>(null);
  const alertOpenRef = useRef(false);
  const levelRef = useRef({ value: 0, updatedAt: 0 });
  const repeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const offlineRef = useRef(false);
  const loggedClipFormatRef = useRef(false);
  // loudest buffer of the clip being recorded, null until one arrives
  const clipLoudestDbRef = useRef<number | null>(null);

  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'int16',
    onBuffer: (buffer) => {
      const db = bufferDb(buffer);
      if (db !== null) clipLoudestDbRef.current = Math.max(clipLoudestDbRef.current ?? db, db);
      // Smooth the meter (fast up, slow down) and limit re-renders to ~10 per second.
      const now = Date.now();
      const next = Math.max(db === null ? 0 : levelFromDb(db), levelRef.current.value * 0.85);
      levelRef.current.value = next;
      if (now - levelRef.current.updatedAt > 100) {
        levelRef.current.updatedAt = now;
        setLevel(next);
      }
    },
  });

  const stopAlertEffects = useCallback(() => {
    if (repeatTimerRef.current) clearInterval(repeatTimerRef.current);
    repeatTimerRef.current = null;
    stopVibration();
    stopAlertAudio();
  }, []);

  const startAlertEffects = useCallback(
    (alert: Alert) => {
      stopAlertEffects();
      const play = (withVoice: boolean) => {
        const { settings: prefs, t: texts, language: lang } = prefsRef.current;
        if (prefs.vibration) vibratePattern(alert.sound.vibration);
        void playAlertAudio({
          priority: alert.priority,
          label: texts.sounds[alert.sound.key],
          language: lang,
          tone: prefs.soundAlerts,
          voice: prefs.voiceAlerts && withVoice,
        });
      };
      play(true);
      if (alert.priority === 'urgent') {
        repeatTimerRef.current = setInterval(() => play(false), URGENT_REPEAT_MS);
      }
    },
    [stopAlertEffects],
  );

  const showAlert = useCallback(
    (alert: Alert) => {
      setLastAlert(alert);
      setRecentAlert(alert);
      if (recentTimerRef.current) clearTimeout(recentTimerRef.current);
      recentTimerRef.current = setTimeout(() => setRecentAlert(null), RECENT_ALERT_MS);
      // app not in front: notify instead
      const notifyIfAway = () => {
        if (AppState.currentState === 'active') return;
        const { t: texts, language: lang } = prefsRef.current;
        void notifyDetection({
          title: texts.sounds[alert.sound.key],
          body: `${texts.priority[alert.priority]} · ${texts.alert.confidence(formatPercent(alert.confidence, lang))}`,
        });
      };
      // quiet sounds only buzz once, no full screen alert
      if (alert.priority === 'info') {
        if (prefsRef.current.settings.vibration) vibratePattern([60]);
        notifyIfAway();
        return;
      }
      const current = currentAlertRef.current;
      // A new alert replaces the one on screen only if it is at least as urgent.
      if (current && PRIORITY_RANK[alert.priority] < PRIORITY_RANK[current.priority]) return;
      currentAlertRef.current = alert;
      setCurrentAlert(alert);
      startAlertEffects(alert);
      notifyIfAway();
      if (!alertOpenRef.current) {
        alertOpenRef.current = true;
        router.push('/alert');
      }
    },
    [startAlertEffects],
  );

  const handlePrediction = useCallback(
    (prediction: Prediction) => {
      const now = Date.now();
      const decision = decideAlert({
        label: prediction.label,
        confidence: prediction.confidence,
        settings: prefsRef.current.settings,
        nowMs: now,
        lastAlertAtMs: lastAlertAtRef.current[prediction.label],
      });
      if (decision.action === 'ignore') return;
      lastAlertAtRef.current[decision.sound.key] = now;
      // priority comes from the user's settings, not the backend
      showAlert({ ...prediction, priority: decision.priority, sound: decision.sound });
    },
    [showAlert],
  );

  const processClip = useCallback(
    async (uri: string, recordedFrom: number, recordedTo: number) => {
      // offline: skip clips instead of queueing them
      if (offlineRef.current || pendingRef.current >= MAX_PENDING_PREDICTIONS) {
        deleteClip(uri);
        return;
      }
      pendingRef.current += 1;
      try {
        const prediction = await api.predict(uri);
        failuresRef.current = 0;
        setError((e) => (e === 'serverError' || e === 'offline' ? null : e));
        // Ignore clips that may contain the app's own alert tone or voice.
        const heardOwnAlert = overlapsAlertAudio(recordedFrom, recordedTo);
        if (runningRef.current && !heardOwnAlert) handlePrediction(prediction);
      } catch (e) {
        failuresRef.current += 1;
        if (failuresRef.current >= FAILURES_BEFORE_ERROR) setError('serverError');
        if (__DEV__) {
          let size = -1;
          try {
            size = new File(uri).size;
          } catch {
            // file already gone
          }
          console.warn('[listening] prediction failed', e, { file: uri.split('/').pop(), size });
        }
      } finally {
        pendingRef.current -= 1;
        deleteClip(uri);
      }
    },
    [handlePrediction],
  );

  const stopStream = useCallback(() => {
    runningRef.current = false;
    loopGuardRef.current.end();
    try {
      stream.stop();
    } catch {
      // not running
    }
    deactivateKeepAwake(KEEP_AWAKE_TAG);
    void setAudioMode({ recording: false }).catch(() => {});
    levelRef.current.value = 0;
    setLevel(0);
    setStatus('idle');
  }, [stream]);

  const runLoop = useCallback(async () => {
    let recoveries = 0;
    const isCurrent = loopGuardRef.current.begin();
    const active = () => runningRef.current && isCurrent();
    // Same as turning listening off and on: expo-audio's stream doesn't recover by itself.
    const restartMic = async () => {
      await stream.stopFileRecordingAsync().catch(() => {});
      try {
        stream.stop();
      } catch {
        // already stopped
      }
      await setAudioMode({ recording: true });
      await stream.start();
      await wait(300);
      // listening was turned off while restarting
      if (!runningRef.current) stopStream();
    };
    while (active()) {
      try {
        await stream.startFileRecordingAsync({ format: 'wav' });
        clipLoudestDbRef.current = null;
        const recordedFrom = Date.now();
        await wait(CLIP_MS);
        if (!active()) break;
        const clip = await stream.stopFileRecordingAsync();
        if (__DEV__ && !loggedClipFormatRef.current) {
          loggedClipFormatRef.current = true;
          console.info(
            `[listening] clip format: ${clip.sampleRate} Hz, ${clip.channels} ch, ${clip.encoding}, ${clip.size} bytes per clip`,
          );
        }
        if (!active()) {
          deleteClip(clip.uri);
          break;
        }
        // Near-silent clips only produce made-up sounds, so they aren't sent.
        const action = clipAction(clipLoudestDbRef.current, clip.size);
        if (action === 'send') void processClip(clip.uri, recordedFrom, Date.now());
        else deleteClip(clip.uri);
        if (action === 'restartMic') {
          if (recoveries >= MAX_LOOP_RECOVERIES) throw new Error('The microphone stopped sending audio');
          recoveries += 1;
          await restartMic();
          continue;
        }
        recoveries = 0;
      } catch (e) {
        if (!active()) break; // stopped mid-clip, nothing to report
        if (__DEV__) console.warn('[listening] recording loop error', e);
        // lost a clip (e.g. audio route changed): restart the mic and keep going
        if (recoveries < MAX_LOOP_RECOVERIES) {
          recoveries += 1;
          try {
            await restartMic();
            continue;
          } catch (restartError) {
            if (__DEV__) console.warn('[listening] microphone restart failed', restartError);
          }
        }
        setError('micError');
        stopStream();
        break;
      }
    }
  }, [stream, processClip, stopStream]);

  const start = useCallback(async () => {
    if (runningRef.current) return;
    // stop() bumps the session so a start still waiting on the permission prompt gets cancelled
    const session = ++sessionRef.current;
    const cancelled = () => session !== sessionRef.current;
    setError(null);
    setStatus('starting');
    try {
      let result = await getRecordingPermissionsAsync();
      if (!result.granted && result.canAskAgain) result = await requestRecordingPermissionsAsync();
      if (cancelled()) return;
      if (!result.granted) {
        setPermission('denied');
        setStatus('idle');
        return;
      }
      setPermission('granted');
      // used when the app is in the background, doesn't block listening
      const names = prefsRef.current.t.notifications;
      void ensureNotificationPermission({
        alerts: names.channelAlerts,
        status: names.channelStatus,
      });
      await setAudioMode({ recording: true });
      await stream.start();
      if (cancelled()) {
        stopStream();
        return;
      }
      await activateKeepAwakeAsync(KEEP_AWAKE_TAG);
      runningRef.current = true;
      failuresRef.current = 0;
      setStatus('listening');
      void runLoop();
    } catch (e) {
      if (__DEV__) console.warn('[listening] could not start', e);
      setError('micError');
      stopStream();
    }
  }, [stream, runLoop, stopStream]);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    resumeOnForegroundRef.current = false;
    stopStream();
  }, [stopStream]);

  const simulate = useCallback(
    (key: SoundClassKey) => {
      const sound = getSoundClass(key);
      if (!sound) return;
      const priority = effectivePriority(prefsRef.current.settings, sound);
      const prediction: Prediction = {
        id: `sim-${Date.now()}`,
        label: sound.key,
        confidence: 0.95,
        priority,
        createdAt: new Date().toISOString(),
      };
      if (api.kind === 'mock') mockApi.addDetection(prediction);
      showAlert({ ...prediction, sound });
    },
    [showAlert],
  );

  const onAlertClosed = useCallback(() => {
    const closed = currentAlertRef.current;
    if (closed) {
      setRecentAlert(closed);
      if (recentTimerRef.current) clearTimeout(recentTimerRef.current);
      recentTimerRef.current = setTimeout(() => setRecentAlert(null), RECENT_ALERT_MS);
    }
    alertOpenRef.current = false;
    currentAlertRef.current = null;
    setCurrentAlert(null);
    stopAlertEffects();
  }, [stopAlertEffects]);

  useEffect(
    () => () => {
      if (recentTimerRef.current) clearTimeout(recentTimerRef.current);
    },
    [],
  );

  // Expo Go can't record in the background, so pause and resume
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void dismissListeningPaused();
        if (resumeOnForegroundRef.current) {
          resumeOnForegroundRef.current = false;
          void start();
        }
      } else if (state === 'background' && runningRef.current) {
        sessionRef.current += 1;
        stopStream();
        resumeOnForegroundRef.current = true;
        const { notifications } = prefsRef.current.t;
        void notifyListeningPaused({
          title: notifications.pausedTitle,
          body: notifications.pausedBody,
        });
      }
    });
    return () => subscription.remove();
  }, [start, stopStream]);

  // offline handling, and resend saved feedback when back online
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const offline = state.isConnected === false || state.isInternetReachable === false;
      if (offline === offlineRef.current) return;
      offlineRef.current = offline;
      if (offline) {
        setError('offline');
      } else {
        failuresRef.current = 0;
        setError((e) => (e === 'offline' ? null : e));
        void syncPendingFeedback();
      }
    });
    return unsubscribe;
  }, []);

  // Send saved feedback after login and whenever the app comes back to the foreground.
  useEffect(() => {
    if (authStatus !== 'signedIn') return;
    void syncPendingFeedback();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncPendingFeedback();
    });
    return () => subscription.remove();
  }, [authStatus]);

  useEffect(() => {
    if (authStatus === 'signedOut') stop();
  }, [authStatus, stop]);

  const value: ListeningContextValue = {
    status,
    permission,
    error,
    level,
    lastAlert,
    recentAlert,
    currentAlert,
    start,
    stop,
    simulate,
    onAlertClosed,
    acknowledgeAlert: stopAlertEffects,
  };

  return <ListeningContext.Provider value={value}>{children}</ListeningContext.Provider>;
}

export function useListening(): ListeningContextValue {
  const context = useContext(ListeningContext);
  if (!context) throw new Error('useListening must be used inside <ListeningProvider>');
  return context;
}
