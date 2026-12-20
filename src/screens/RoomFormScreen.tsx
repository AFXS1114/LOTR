import React, { useEffect, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { parseFixed2, toInputText } from '../domain/money';
import { Button } from '../components/Button';
import { MoneyField, TextField } from '../components/Fields';
import { ErrorBanner, FormScreen, LoadingView } from '../components/Layout';

type Props = NativeStackScreenProps<RootStackParamList, 'RoomForm'>;

export default function RoomFormScreen({ route, navigation }: Props) {
  const roomId = route.params?.roomId;
  const { settings } = useSettings();
  const toast = useToast();
  const [loading, setLoading] = useState(!!roomId);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [rate, setRate] = useState(settings.defaultRoomRateMinor ? toInputText(settings.defaultRoomRateMinor) : '');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ name?: string; rate?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    repo.rooms
      .get(roomId)
      .then((r) => {
        if (!r) return setFormError('This room no longer exists.');
        setName(r.name);
        setRate(toInputText(r.monthlyRateMinor));
        setNotes(r.notes);
      })
      .catch((e) => setFormError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [roomId]);

  const save = async () => {
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Enter a room name or number.';
    const rateMinor = parseFixed2(rate);
    if (rateMinor === null) next.rate = 'Enter the monthly rate, e.g. 3500 or 3500.50.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length || rateMinor === null) return;

    setSaving(true);
    try {
      const input = { name, monthlyRateMinor: rateMinor, notes };
      if (roomId) await repo.rooms.update(roomId, input);
      else await repo.rooms.create(input);
      toast(roomId ? 'Room updated' : `Room ${name.trim()} added`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingView />;

  return (
    <FormScreen footer={<Button title={roomId ? 'Save changes' : 'Add room'} onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />
      <TextField label="Room name or number" value={name} onChangeText={setName} error={errors.name} placeholder="e.g. 101 or Room A" autoCapitalize="words" />
      <MoneyField
        label="Monthly rate"
        value={rate}
        onChangeText={setRate}
        error={errors.rate}
        prefix={settings.currencySymbol}
        helper={roomId ? 'Applies to future move-ins. Current tenants keep their agreed rent.' : undefined}
      />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Floor, size, inclusions…" />
    </FormScreen>
  );
}
