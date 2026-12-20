import React, { useEffect, useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { today } from '../domain/dates';
import { parseFixed2, toInputText } from '../domain/money';
import { Button } from '../components/Button';
import { DateField, MoneyField, SelectField, TextField } from '../components/Fields';
import { Card, EmptyState, ErrorBanner, ErrorView, FormScreen, LoadingView } from '../components/Layout';

type Props = NativeStackScreenProps<RootStackParamList, 'MoveIn'>;

export default function MoveInScreen({ route, navigation }: Props) {
  const fixedTenant = route.params?.tenantId ?? null;
  const fixedRoom = route.params?.roomId ?? null;
  const { settings, money } = useSettings();
  const toast = useToast();

  const { data, loading, error, retry } = useFocusQuery(async () => {
    const [tenants, rooms] = await Promise.all([repo.overview.tenantsWithStatus(), repo.overview.roomsWithStatus()]);
    return { tenants, rooms };
  });

  const [tenantId, setTenantId] = useState<string | null>(fixedTenant);
  const [roomId, setRoomId] = useState<string | null>(fixedRoom);
  const [startDate, setStartDate] = useState(today());
  const [rent, setRent] = useState('');
  const [rentTouched, setRentTouched] = useState(false);
  const [deposit, setDeposit] = useState('');
  const [dueDay, setDueDay] = useState(String(settings.defaultDueDay));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Prefill rent from the chosen room's rate until the user types their own.
  useEffect(() => {
    if (rentTouched || !data || !roomId) return;
    const r = data.rooms.find((x) => x.room.id === roomId);
    if (r) setRent(toInputText(r.room.monthlyRateMinor));
  }, [data, roomId, rentTouched]);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;

  if (!fixedTenant && data.tenants.length === 0) {
    return (
      <Card style={{ margin: 16 }}>
        <EmptyState
          icon="person-add-outline"
          title="Add a tenant first"
          message="You need at least one tenant before you can assign a room."
          actionLabel="Add a tenant"
          onAction={() => navigation.replace('TenantForm')}
        />
      </Card>
    );
  }
  const availableRooms = data.rooms.filter((r) => !r.lease);
  if (!fixedRoom && availableRooms.length === 0) {
    return (
      <Card style={{ margin: 16 }}>
        <EmptyState
          icon="bed-outline"
          title="No rooms available"
          message="Every room is occupied. Add a new room, or move a tenant out first."
          actionLabel="Add a room"
          onAction={() => navigation.replace('RoomForm')}
        />
      </Card>
    );
  }

  const tenant = data.tenants.find((t) => t.tenant.id === tenantId);
  const room = data.rooms.find((r) => r.room.id === roomId);

  const save = async () => {
    const next: Record<string, string> = {};
    if (!tenantId) next.tenant = 'Choose a tenant.';
    if (!roomId) next.room = 'Choose a room.';
    const rentMinor = parseFixed2(rent);
    if (rentMinor === null || rentMinor <= 0) next.rent = 'Enter the monthly rent, more than zero.';
    const depositMinor = deposit.trim() ? parseFixed2(deposit) : 0;
    if (depositMinor === null) next.deposit = 'Enter a valid amount, or leave it empty.';
    const day = Number(dueDay);
    if (!Number.isInteger(day) || day < 1 || day > 28) next.dueDay = 'Use a day from 1 to 28.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length || !tenantId || !roomId || rentMinor === null || depositMinor === null) return;

    setSaving(true);
    try {
      await repo.leases.moveIn({ tenantId, roomId, startDate, monthlyRentMinor: rentMinor, depositMinor, dueDay: day });
      toast(`${tenant?.tenant.fullName ?? 'Tenant'} moved into Room ${room?.room.name ?? ''}`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen footer={<Button title="Confirm move-in" icon="key-outline" onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />
      <SelectField
        label="Tenant"
        value={tenantId}
        disabled={!!fixedTenant}
        error={errors.tenant}
        onChange={setTenantId}
        options={data.tenants.map((t) => ({
          value: t.tenant.id,
          label: t.tenant.fullName,
          sublabel: t.activeLeases.length ? `Currently in Room ${t.activeLeases.map((l) => l.roomName).join(', ')}` : undefined,
        }))}
      />
      <SelectField
        label="Room"
        value={roomId}
        disabled={!!fixedRoom}
        error={errors.room}
        onChange={(id) => {
          setRoomId(id);
          setRentTouched(false);
        }}
        options={(fixedRoom ? data.rooms.filter((r) => r.room.id === fixedRoom) : availableRooms).map((r) => ({
          value: r.room.id,
          label: `Room ${r.room.name}`,
          sublabel: `${money(r.room.monthlyRateMinor)} / month`,
        }))}
        emptyText="No rooms are available."
      />
      <DateField label="Move-in date" value={startDate} onChange={setStartDate} maximumDate={new Date()} helper="Rent is billed from this month. The first month is due on the move-in date." />
      <MoneyField
        label="Monthly rent"
        value={rent}
        onChangeText={(t) => {
          setRent(t);
          setRentTouched(true);
        }}
        prefix={settings.currencySymbol}
        error={errors.rent}
        helper="Pre-filled from the room rate. Change it if you agreed a different rent."
      />
      <MoneyField label="Security deposit (optional)" value={deposit} onChangeText={setDeposit} prefix={settings.currencySymbol} error={errors.deposit} />
      <TextField label="Rent due day of the month" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" maxLength={2} error={errors.dueDay} helper="1 to 28" />
    </FormScreen>
  );
}
