import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ALERTS_CHANNEL = 'sound-alerts';
const STATUS_CHANNEL = 'listening-status';

let channelsReady = false;

// Expo Go crashes when creating Android channels, so use the default channel there
const IN_EXPO_GO = isRunningInExpoGo();
let pausedNotificationId: string | null = null;

// While the app is open, alerts are shown full screen, so no extra banner.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function setupChannels(names: { alerts: string; status: string }) {
  if (Platform.OS !== 'android' || channelsReady || IN_EXPO_GO) return;
  await Notifications.setNotificationChannelAsync(ALERTS_CHANNEL, {
    name: names.alerts,
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 600, 200, 600, 200, 600],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    // no `sound` key, it would look for a custom sound file
    lightColor: '#B91C1C',
  });
  await Notifications.setNotificationChannelAsync(STATUS_CHANNEL, {
    name: names.status,
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  channelsReady = true;
}

export async function ensureNotificationPermission(names: { alerts: string; status: string }) {
  try {
    await setupChannels(names);
  } catch (e) {
    if (__DEV__) console.warn('[notifications] channels', e);
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted && current.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch (e) {
    if (__DEV__) console.warn('[notifications] permission', e);
  }
}

export async function notifyDetection(content: { title: string; body: string }) {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: content.title,
        body: content.body,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        color: '#1649D2',
        data: { kind: 'detection' },
      },
      trigger: channelsReady ? { channelId: ALERTS_CHANNEL } : null,
    });
  } catch (e) {
    if (__DEV__) console.warn('[notifications] detection', e);
  }
}

export async function notifyListeningPaused(content: { title: string; body: string }) {
  try {
    await dismissListeningPaused();
    pausedNotificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: content.title,
        body: content.body,
        color: '#1649D2',
        data: { kind: 'paused' },
      },
      trigger: channelsReady ? { channelId: STATUS_CHANNEL } : null,
    });
  } catch (e) {
    if (__DEV__) console.warn('[notifications] paused', e);
  }
}

export async function dismissListeningPaused() {
  if (!pausedNotificationId) return;
  const id = pausedNotificationId;
  pausedNotificationId = null;
  await Notifications.dismissNotificationAsync(id).catch(() => {});
}
