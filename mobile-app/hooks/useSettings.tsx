import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { ThemeChoice } from '@/config/appearance';
import { nearestSensitivity } from '@/config/sensitivity';
import {
  ALERTABLE_CLASSES,
  DEFAULT_CONFIDENCE_THRESHOLD,
  type SoundClassKey,
} from '@/config/soundClasses';

export { SENSITIVITY_LEVELS } from '@/config/sensitivity';

const STORAGE_KEY = 'soundbeacon.settings';

export type HearingProfile = 'deaf' | 'hardOfHearing';

export type AlertPriority = 'urgent' | 'important' | 'info';

export type EmergencyContact = { name: string; phone: string; includeLocation: boolean };

export type Settings = {
  onboardingComplete: boolean;
  hearingProfile: HearingProfile;
  soundAlerts: boolean;
  voiceAlerts: boolean;
  vibration: boolean;
  threshold: number;
  enabledSounds: Partial<Record<SoundClassKey, boolean>>;
  soundPriority: Partial<Record<SoundClassKey, AlertPriority>>;
  emergencyContact: EmergencyContact | null;
  theme: ThemeChoice;
};

const DEFAULTS: Settings = {
  onboardingComplete: false,
  hearingProfile: 'deaf',
  soundAlerts: false,
  voiceAlerts: false,
  vibration: true,
  threshold: DEFAULT_CONFIDENCE_THRESHOLD,
  enabledSounds: Object.fromEntries(ALERTABLE_CLASSES.map((c) => [c.key, true])),
  soundPriority: {},
  emergencyContact: null,
  theme: 'system',
};

export function isSoundEnabled(settings: Settings, key: SoundClassKey): boolean {
  return settings.enabledSounds[key] !== false;
}

export function defaultsForProfile(profile: HearingProfile): Partial<Settings> {
  return profile === 'hardOfHearing'
    ? { hearingProfile: profile, soundAlerts: true, voiceAlerts: true }
    : { hearingProfile: profile, soundAlerts: false, voiceAlerts: false };
}

type SettingsContextValue = {
  settings: Settings;
  ready: boolean;
  update: (changes: Partial<Settings>) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
        setSettings({ ...saved, threshold: nearestSensitivity(saved.threshold) });
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  function update(changes: Partial<Settings>) {
    setSettings((current) => {
      const next = { ...current, ...changes };
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }

  return (
    <SettingsContext.Provider value={{ settings, ready, update }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used inside <SettingsProvider>');
  return context;
}
