import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';

import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { ToggleRow } from '@/components/ToggleRow';
import { ListGroup } from '@/components/ui/ListGroup';
import { useI18n } from '@/hooks/useI18n';
import { useSettings } from '@/hooks/useSettings';
import { isValidPhone } from '@/services/alertRules';

export default function EmergencyContactScreen() {
  const { t } = useI18n();
  const { settings, update } = useSettings();
  const saved = settings.emergencyContact;
  const [name, setName] = useState(saved?.name ?? '');
  const [phone, setPhone] = useState(saved?.phone ?? '');
  const [includeLocation, setIncludeLocation] = useState(saved?.includeLocation ?? false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [locationDenied, setLocationDenied] = useState(false);

  async function onLocationChange(on: boolean) {
    if (!on) {
      setIncludeLocation(false);
      return;
    }
    const { status } = await Location.requestForegroundPermissionsAsync().catch(() => ({ status: 'denied' }));
    const granted = status === 'granted';
    setIncludeLocation(granted);
    setLocationDenied(!granted);
  }

  function save() {
    const next: { name?: string; phone?: string } = {};
    if (!name.trim()) next.name = t.emergency.nameRequired;
    if (!isValidPhone(phone.trim())) next.phone = t.emergency.invalidPhone;
    setErrors(next);
    if (next.name || next.phone) return;
    update({ emergencyContact: { name: name.trim(), phone: phone.trim(), includeLocation } });
    router.back();
  }

  function remove() {
    update({ emergencyContact: null });
    router.back();
  }

  return (
    <Screen avoidKeyboard edges={['left', 'right', 'bottom']}>
      <AppText muted>{t.emergency.explain}</AppText>
      <TextField
        label={t.emergency.name}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setErrors((e) => ({ ...e, name: undefined }));
        }}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        error={errors.name}
      />
      <TextField
        label={t.emergency.phone}
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setErrors((e) => ({ ...e, phone: undefined }));
        }}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        error={errors.phone}
      />
      <ListGroup footer={locationDenied ? t.emergency.locationDenied : t.emergency.locationHint}>
        <ToggleRow
          label={t.emergency.includeLocation}
          value={includeLocation}
          onValueChange={(on) => void onLocationChange(on)}
        />
      </ListGroup>
      <AppButton label={t.emergency.save} onPress={save} />
      {saved ? <AppButton label={t.emergency.remove} variant="secondary" onPress={remove} /> : null}
    </Screen>
  );
}
