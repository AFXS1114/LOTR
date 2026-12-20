import React, { useEffect, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useToast } from '../context/Toast';
import { Button } from '../components/Button';
import { TextField } from '../components/Fields';
import { ErrorBanner, FormScreen, LoadingView } from '../components/Layout';

type Props = NativeStackScreenProps<RootStackParamList, 'TenantForm'>;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function TenantFormScreen({ route, navigation }: Props) {
  const tenantId = route.params?.tenantId;
  const toast = useToast();
  const [loading, setLoading] = useState(!!tenantId);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergency, setEmergency] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; email?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenantId) return;
    repo.tenants
      .get(tenantId)
      .then((t) => {
        if (!t) return setFormError('This tenant no longer exists.');
        setFullName(t.fullName);
        setPhone(t.phone);
        setEmail(t.email);
        setEmergency(t.emergencyContact);
        setNotes(t.notes);
      })
      .catch((e) => setFormError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [tenantId]);

  const save = async () => {
    const next: typeof errors = {};
    if (!fullName.trim()) next.fullName = 'Enter the tenant’s full name.';
    if (email.trim() && !EMAIL.test(email.trim())) next.email = 'Enter a valid email, or leave it empty.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const input = { fullName, phone, email, emergencyContact: emergency, notes };
      if (tenantId) await repo.tenants.update(tenantId, input);
      else await repo.tenants.create(input);
      toast(tenantId ? 'Tenant updated' : `${fullName.trim()} added`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingView />;

  return (
    <FormScreen footer={<Button title={tenantId ? 'Save changes' : 'Add tenant'} onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />
      <TextField label="Full name" value={fullName} onChangeText={setFullName} error={errors.fullName} autoCapitalize="words" />
      <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="Optional" />
      <TextField label="Email" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="Optional" />
      <TextField label="Emergency contact" value={emergency} onChangeText={setEmergency} placeholder="Name and number (optional)" />
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Occupation, house rules agreed, etc." />
    </FormScreen>
  );
}
