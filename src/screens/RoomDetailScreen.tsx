import React from 'react';
import { View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { formatDate, formatPeriod } from '../domain/dates';
import { formatDecimal } from '../domain/money';
import { UTILITY } from '../domain/utilities';
import { Button } from '../components/Button';
import { confirm } from '../components/confirm';
import { Badge, Card, ErrorView, KeyValue, LoadingView, Screen, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';

type Props = NativeStackScreenProps<RootStackParamList, 'RoomDetail'>;

export default function RoomDetailScreen({ route, navigation }: Props) {
  const { roomId } = route.params;
  const { money } = useSettings();
  const toast = useToast();
  const { data, loading, error, retry } = useFocusQuery(async () => {
    const [room, leases, readings] = await Promise.all([
      repo.rooms.get(roomId),
      repo.leases.listForRoom(roomId),
      repo.readings.listForRoom(roomId),
    ]);
    return { room, leases, readings };
  });

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;
  if (!data.room) return <ErrorView message="This room no longer exists." onRetry={() => navigation.goBack()} />;

  const { room, leases, readings } = data;
  const active = leases.find((l) => l.status === 'active') ?? null;
  const past = leases.filter((l) => l.status === 'ended');
  const hasAnySubmeter = room.hasWaterSubmeter || room.hasPowerSubmeter;
  const submeterLabels = [
    room.hasWaterSubmeter ? 'Water' : null,
    room.hasPowerSubmeter ? 'Power' : null,
  ].filter(Boolean);

  const deleteRoom = () =>
    confirm({
      title: `Delete Room ${room.name}?`,
      message: 'The room will be removed from your list. Past tenant and payment history stays in your records.',
      confirmLabel: 'Delete room',
      destructive: true,
      onConfirm: async () => {
        try {
          await repo.rooms.remove(room.id);
          toast(`Room ${room.name} deleted`);
          navigation.goBack();
        } catch (e) {
          toast(errorMessage(e), 'error');
        }
      },
    });

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T variant="h1">Room {room.name}</T>
          <Badge label={active ? 'Occupied' : 'Available'} tone={active ? 'neutral' : 'success'} />
        </View>
        <T tone="muted" style={{ marginTop: 4 }}>
          {money(room.monthlyRateMinor)} / month
        </T>
        <T variant="caption" tone="muted" style={{ marginTop: 4 }}>
          Submeters: {submeterLabels.length ? submeterLabels.join(' & ') : 'None'}
        </T>
        {room.notes ? <T style={{ marginTop: 8 }}>{room.notes}</T> : null}
      </Card>

      {active ? (
        <>
          <SectionTitle title="Current tenant" />
          <Card onPress={() => navigation.navigate('TenantDetail', { tenantId: active.tenantId })}>
            <T variant="title">{active.tenantName}</T>
            <KeyValue label="Moved in" value={formatDate(active.startDate)} />
            <KeyValue label="Rent" value={`${money(active.monthlyRentMinor)} / month`} />
            <KeyValue label="Deposit" value={money(active.depositMinor)} />
          </Card>
          <View style={{ gap: 8 }}>
            <Button title="View dues and payments" variant="secondary" icon="receipt-outline" onPress={() => navigation.navigate('Ledger', { leaseId: active.id })} />
            <Button title="Move tenant out" variant="danger" icon="log-out-outline" onPress={() => navigation.navigate('MoveOut', { leaseId: active.id })} />
          </View>
        </>
      ) : (
        <Button title="Move a tenant in" icon="key-outline" onPress={() => navigation.navigate('MoveIn', { roomId: room.id })} />
      )}

      <SectionTitle
        title="Meter readings"
        actionLabel={hasAnySubmeter ? 'Record' : undefined}
        onAction={hasAnySubmeter ? () => navigation.navigate('MeterReading', { roomId: room.id }) : undefined}
      />
      {!hasAnySubmeter && readings.length === 0 ? (
        <Card>
          <T tone="muted">No utility submeters enabled for this room. Enable them in Edit room to track water or power.</T>
        </Card>
      ) : readings.length === 0 ? (
        <Card>
          <T tone="muted">No readings yet. Record the first water and power readings to start billing utilities.</T>
        </Card>
      ) : (
        <Card>
          {readings.slice(0, 6).map((r) => (
            <KeyValue
              key={r.id}
              label={`${UTILITY[r.kind].label}, ${formatPeriod(r.period)}`}
              value={
                r.isBaseline
                  ? `${formatDecimal(r.readingX100)} ${UTILITY[r.kind].unit} (start)`
                  : `${formatDecimal(r.consumptionX100)} ${UTILITY[r.kind].unit} · ${money(r.amountMinor)}`
              }
            />
          ))}
        </Card>
      )}

      {past.length > 0 ? (
        <>
          <SectionTitle title="Past tenants" />
          {past.map((l) => (
            <Card key={l.id} onPress={() => navigation.navigate('Ledger', { leaseId: l.id })}>
              <T variant="title">{l.tenantName}</T>
              <T variant="caption" tone="muted">
                {formatDate(l.startDate)} to {l.endDate ? formatDate(l.endDate) : '—'}
              </T>
            </Card>
          ))}
        </>
      ) : null}

      <View style={{ gap: 8, marginTop: 16 }}>
        <Button title="Edit room" variant="secondary" icon="create-outline" onPress={() => navigation.navigate('RoomForm', { roomId: room.id })} />
        <Button title="Delete room" variant="danger" icon="trash-outline" onPress={deleteRoom} />
      </View>
    </Screen>
  );
}
