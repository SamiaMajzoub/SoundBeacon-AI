import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { RippleField } from '@/components/beacon/RippleField';
import { Icon } from '@/components/icons/Icon';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { MinTouchSize, Night, Radius, Spacing } from '@/config/theme';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useTheme } from '@/hooks/useTheme';
import { AuthFailure, type AuthErrorCode } from '@/services/auth';

type Mode = 'logIn' | 'signUp';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6; // Supabase's default minimum

export default function LoginScreen() {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const { signIn, signUp } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [mode, setMode] = useState<Mode>('logIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [formError, setFormError] = useState<AuthErrorCode | null>(null);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  function changeMode(next: Mode) {
    if (next === mode) return;
    void Haptics.selectionAsync().catch(() => {});
    setMode(next);
    setEmailError(undefined);
    setPasswordError(undefined);
    setFormError(null);
  }

  function validate(trimmedEmail: string): boolean {
    const nextEmailError = !trimmedEmail
      ? t.authErrors.emailRequired
      : !EMAIL_PATTERN.test(trimmedEmail)
        ? t.authErrors.emailInvalid
        : undefined;
    const nextPasswordError = !password
      ? t.authErrors.passwordRequired
      : mode === 'signUp' && password.length < MIN_PASSWORD_LENGTH
        ? t.authErrors.passwordTooShort
        : undefined;
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    return !nextEmailError && !nextPasswordError;
  }

  async function submit() {
    Keyboard.dismiss();
    const trimmedEmail = email.trim();
    setFormError(null);
    setConfirmationSentTo(null);
    if (!validate(trimmedEmail)) return;

    setSubmitting(true);
    try {
      if (mode === 'logIn') {
        await signIn(trimmedEmail, password, remember);
      } else {
        const result = await signUp(trimmedEmail, password, remember);
        if (result.needsEmailConfirmation) {
          setConfirmationSentTo(trimmedEmail);
          setPassword('');
          setMode('logIn');
        }
      }
    } catch (error) {
      setFormError(error instanceof AuthFailure ? error.code : 'unknown');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.hero}>
        <RippleField level={0} active={false} idleRings color={Night.signal} coreSize={0}>
          <View style={styles.heroText}>
            <Logo height={44} variant="white" style={styles.logo} />
            <AppText variant="large" center color={Night.muted}>
              {t.common.tagline}
            </AppText>
          </View>
        </RippleField>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={[styles.panel, { backgroundColor: scheme === 'dark' ? colors.surface : colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.flex}>
          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">

      <View
        role="tablist"
        accessibilityLabel={t.auth.modeLabel}
        style={[styles.segmented, { backgroundColor: colors.hairline }]}>
        {(['logIn', 'signUp'] as const).map((option) => {
          const selected = mode === option;
          return (
            <Pressable
              key={option}
              role="tab"
              accessibilityState={{ selected }}
              onPress={() => changeMode(option)}
              style={[styles.segment, selected && { backgroundColor: scheme === 'dark' ? colors.accent : colors.surface }]}>
              <AppText
                weight={selected ? 'heavy' : 'bold'}
                center
                color={selected ? (scheme === 'dark' ? colors.onAccent : colors.text) : colors.textMuted}>
                {option === 'logIn' ? t.auth.logIn : t.auth.signUp}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {confirmationSentTo ? (
        <Notice
          tone="info"
          title={t.auth.checkEmailTitle}
          message={t.auth.checkEmailBody(confirmationSentTo)}
        />
      ) : null}
      {formError ? <Notice tone="error" message={t.authErrors[formError]} /> : null}

      <TextField
        label={t.auth.email}
        value={email}
        onChangeText={setEmail}
        error={emailError}
        placeholder={t.auth.emailPlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!submitting}
      />

      <TextField
        ref={passwordRef}
        label={t.auth.password}
        value={password}
        onChangeText={setPassword}
        error={passwordError}
        hint={mode === 'signUp' ? t.auth.passwordHint : undefined}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
        textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
        returnKeyType="done"
        onSubmitEditing={submit}
        editable={!submitting}
        accessory={
          <Pressable
            role="button"
            accessibilityLabel={showPassword ? t.auth.hidePassword : t.auth.showPassword}
            hitSlop={12}
            onPress={() => setShowPassword((v) => !v)}>
            <Icon name={showPassword ? 'eyeOff' : 'eye'} size={24} color={colors.textMuted} />
          </Pressable>
        }
      />

      <ToggleRow label={t.auth.stayLoggedIn} value={remember} onValueChange={setRemember} />

      <AppButton
        label={mode === 'logIn' ? t.auth.submitLogIn : t.auth.submitSignUp}
        loading={submitting}
        onPress={submit}
      />
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Night.background },
  flex: { flex: 1 },
  hero: { height: 250 },
  heroText: { alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  logo: { maxWidth: '100%' },
  panel: { flex: 1, borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet, overflow: 'hidden' },
  form: { padding: Spacing.lg, gap: Spacing.lg },
  segmented: {
    flexDirection: 'row',
    borderRadius: Radius.row,
    padding: Spacing.xs,
    gap: Spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: MinTouchSize - Spacing.sm,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
});
