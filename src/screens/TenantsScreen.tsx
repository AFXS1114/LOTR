import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { repo } from '../data';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useRootNav } from '../navigation/types';
import { Badge, Card, EmptyState, ErrorView, Fab, LoadingView, Screen } from '../components/Layout';
import { TextField } from '../components/Fields';
import { T } from '../components/Text';

export default function TenantsScreen() {
  const nav = useRootNav();
  const { money } = useSettings();
  const [query, setQuery] = useState('');
  const { data, loading, error, refreshing, retry, refresh } = useFocusQuery(() => repo.overview.tenantsWithStatus());

  if (loading && !data) return <LoadingView label="Loading tenants…" />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;

  const q = query.trim().toLowerCase();
  const shown = data.filter(
    (t) =>
      !q ||
      t.tenant.fullName.toLowerCase().includes(q) ||
      t.tenant.phone.includes(q) ||
      t.activeLeases.some((l) => l.roomName.toLowerCase().includes(q)),
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen onRefresh={refresh} refreshing={refreshing} withFab>
        {data.length === 0 ? (
          <Card>
            <EmptyState
              icon="people-outline"
              title="No tenants yet"
              message="Add a tenant, then move them into a room to start tracking rent."
              actionLabel="Add a tenant"
              onAction={() => nav.navigate('TenantForm')}
            />
          </Card>
        ) : (
          <>
            <TextField label="Search" value={query} onChangeText={setQuery} placeholder="Name, phone, or room" autoCorrect={false} />
            {shown.length === 0 ? (
              <Card>
                <T tone="muted">No tenants match “{query.trim()}”.</T>
              </Card>
            ) : (
              shown.map(({ tenant, activeLeases, balanceMinor, overdueMinor }) => (
                <Card key={tenant.id} onPress={() => nav.navigate('TenantDetail', { tenantId: tenant.id })}>
                  <View style={styles.row}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <T variant="title">{tenant.fullName}</T>
                      <T variant="caption" tone="muted">
                        {activeLeases.length ? activeLeases.map((l) => `Room ${l.roomName}`).join(', ') : 'No room assigned'}
                      </T>
                    </View>
                    {overdueMinor > 0 ? (
                      <Badge label={`Overdue ${money(overdueMinor)}`} tone="danger" />
                    ) : balanceMinor > 0 ? (
                      <Badge label={`Owes ${money(balanceMinor)}`} tone="warn" />
                    ) : activeLeases.length ? (
                      <Badge label="Paid up" tone="success" />
                    ) : null}
                  </View>
                </Card>
              ))
            )}
          </>
        )}
      </Screen>
      {data.length > 0 ? <Fab label="Add tenant" onPress={() => nav.navigate('TenantForm')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
