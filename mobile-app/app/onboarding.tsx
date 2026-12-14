import { requestRecordingPermissionsAsync } from 'expo-audio';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { ChoiceCard } from '@/components/ChoiceCard';
import { Icon } from '@/components/icons/Icon';
import { Screen } from '@/components/Screen';
import { Spacing } from '@/config/theme';
import { useI18n } from '@/hooks/useI18n';
import { defaultsForProfile, useSettings, type HearingProfile } from '@/hooks/useSettings';
import { useTheme } from '@/hooks/useTheme';

const TOTAL_STEPS = 2;

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { update } = useSettings();
  const [step, setStep] = useState<1 | 2>(1);
  const [profile, setProfile] = useState<HearingProfile | null>(null);
  const [asking, setAsking] = useState(false);

  function finish() {
    update({ ...defaultsForProfile(profile ?? 'deaf'), onboardingComplete: true });
  }

  async function allowMicrophone() {
    setAsking(true);
    try {
      await requestRecordingPermissionsAsync(); // if refused, Home explains how to turn it on
    } catch {
      // ignore: Home will ask again when the user starts listening
    } finally {
      setAsking(false);
      finish();
    }
  }

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} centered>
      <AppText variant="caption" muted weight="bold" center>
        {t.onboarding.stepOf(step, TOTAL_STEPS)}
      </AppText>

      {step === 1 ? (
        <>
          <View style={styles.header}>
            <AppText variant="title" center>
              {t.onboarding.hearingTitle}
            </AppText>
            <AppText variant="large" muted center>
              {t.onboarding.hearingBody}
            </AppText>
          </View>
          <View role="radiogroup" accessibilityLabel={t.onboarding.hearingTitle} style={styles.choices}>
            <ChoiceCard
              icon="eye"
              title={t.onboarding.deafTitle}
              description={t.onboarding.deafBody}
              selected={profile === 'deaf'}
              onPress={() => setProfile('deaf')}
            />
            <ChoiceCard
              icon="volume"
              title={t.onboarding.hohTitle}
              description={t.onboarding.hohBody}
              selected={profile === 'hardOfHearing'}
              onPress={() => setProfile('hardOfHearing')}
            />
          </View>
          <AppText muted center>
            {t.onboarding.changeLater}
          </AppText>
          <AppButton label={t.onboarding.continue} disabled={!profile} onPress={() => setStep(2)} />
        </>
      ) : (
        <>
          <View style={styles.header}>
            <View style={[styles.iconCircle, { backgroundColor: colors.surface }]}>
              <Icon name="mic" size={64} color={colors.accent} strokeWidth={1.8} />
            </View>
            <AppText variant="title" center>
              {t.onboarding.micTitle}
            </AppText>
            <AppText variant="large" muted center>
              {t.onboarding.micBody}
            </AppText>
          </View>
          <AppButton label={t.onboarding.allowMic} loading={asking} onPress={allowMicrophone} />
          <AppButton label={t.onboarding.notNow} variant="secondary" onPress={finish} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: Spacing.sm },
  choices: { gap: Spacing.md },
  iconCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
});
