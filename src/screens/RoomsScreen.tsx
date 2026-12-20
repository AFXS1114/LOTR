import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { repo } from '../data';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useRootNav } from '../navigation/types';
import { Badge, Card, EmptyState, ErrorView, Fab, LoadingView, Screen } from '../components/Layout';
import { Segmented } from '../components/Fields';
import { T } from '../components/Text';
import { colors } from '../theme/theme';

type Filter = 'all' | 'available' | 'occupied';

export default function RoomsScreen() {
  const nav = useRootNav();
  const { money } = useSettings();
  const [filter, setFilter] = useState<Filter>('all');
  const { data, loading, error, refreshing, retry, refresh } = useFocusQuery(() => repo.overview.roomsWithStatus());

  if (loading && !data) return <LoadingView label="Loading rooms…" />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;

  const available = data.filter((r) => !r.lease).length;
  const shown = data.filter((r) => (filter === 'all' ? true : filter === 'available' ? !r.lease : !!r.lease));

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={refresh} refreshing={refreshing} withFab>
        {data.length === 0 ? (
          <Card>
            <EmptyState
              icon="bed-outline"
              title="No rooms yet"
              message="Add the rooms you rent out, with their monthly rate."
              actionLabel="Add a room"
              onAction={() => nav.navigate('RoomForm')}
            />
          </Card>
        ) : (
          <>
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: `All (${data.length})` },
                { value: 'available', label: `Available (${available})` },
                { value: 'occupied', label: `Occupied (${data.length - available})` },
              ]}
            />
            {shown.length === 0 ? (
              <Card>
                <EmptyState
                  icon={filter === 'available' ? 'checkmark-done-outline' : 'key-outline'}
                  title={filter === 'available' ? 'No vacant rooms' : 'No occupied rooms'}
                  message={
                    filter === 'available'
                      ? 'Every room has a tenant right now.'
                      : 'Move a tenant into a room to see it here.'
                  }
                />
              </Card>
            ) : (
              shown.map(({ room, lease, overdueMinor }) => (
                <Card key={room.id} onPress={() => nav.navigate('RoomDetail', { roomId: room.id })}>
                  <View style={styles.row}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <T variant="h2">Room {room.name}</T>
                      <T tone="muted">{money(room.monthlyRateMinor)} / month</T>
                      {lease ? (
                        <T variant="caption" style={{ marginTop: 6, color: colors.text }}>
                          {lease.tenantName}
                        </T>
                      ) : null}
                    </View>
                    {!lease ? (
                      <Badge label="Available" tone="success" />
                    ) : overdueMinor > 0 ? (
                      <Badge label="Overdue" tone="danger" />
                    ) : (
                      <Badge label="Occupied" tone="neutral" />
                    )}
                  </View>
                </Card>
              ))
            )}
          </>
        )}
      </Screen>
      {data.length > 0 ? <Fab label="Add room" onPress={() => nav.navigate('RoomForm')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
