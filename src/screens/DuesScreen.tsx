import React, { useState } from 'react';
import { View } from 'react-native';
import { repo } from '../data';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useRootNav } from '../navigation/types';
import { daysBetween, formatDate, today } from '../domain/dates';
import { Badge, Card, EmptyState, ErrorView, LoadingView, Screen } from '../components/Layout';
import { Segmented } from '../components/Fields';
import { T } from '../components/Text';
import { colors, space } from '../theme/theme';

type Filter = 'owing' | 'overdue' | 'all';

export default function DuesScreen() {
  const nav = useRootNav();
  const { money } = useSettings();
  const [filter, setFilter] = useState<Filter>('owing');
  const { data, loading, error, refreshing, retry, refresh } = useFocusQuery(() => repo.ledger.listDues());

  if (loading && !data) return <LoadingView label="Loading dues…" />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return null;

  const outstanding = data.reduce((s, d) => s + Math.max(0, d.balanceMinor), 0);
  const overdue = data.reduce((s, d) => s + d.overdueMinor, 0);
  const shown = data.filter((d) => (filter === 'overdue' ? d.overdueMinor > 0 : filter === 'owing' ? d.balanceMinor > 0 : true));

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      {data.length === 0 ? (
        <Card>
          <EmptyState
            icon="cash-outline"
            title="No dues yet"
            message="Once a tenant moves into a room, their monthly rent and utility bills appear here."
          />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ flex: 1 }}>
                <T variant="caption" tone="muted">
                  Still to collect
                </T>
                <T variant="h1">{money(outstanding)}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="caption" tone="muted">
                  Overdue
                </T>
                <T variant="h1" tone={overdue > 0 ? 'danger' : 'success'}>
                  {money(overdue)}
                </T>
              </View>
            </View>
          </Card>
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'owing', label: 'Owing' },
              { value: 'overdue', label: 'Overdue' },
              { value: 'all', label: 'All' },
            ]}
          />
          {shown.length === 0 ? (
            <Card>
              <EmptyState
                icon="checkmark-circle-outline"
                title={filter === 'overdue' ? 'Nothing overdue' : 'Everyone is paid up'}
                message="Switch to All to see every tenant."
              />
            </Card>
          ) : (
            shown.map((d) => (
              <Card key={d.lease.id} onPress={() => nav.navigate('Ledger', { leaseId: d.lease.id })}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1, paddingRight: space.md }}>
                    <T variant="title">{d.lease.tenantName}</T>
                    <T variant="caption" tone="muted">
                      Room {d.lease.roomName}
                      {d.lease.status === 'ended' ? ' · moved out' : ''}
                    </T>
                    {d.oldestOverdueDate ? (
                      <T variant="caption" tone="danger" style={{ marginTop: 4 }}>
                        {daysBetween(d.oldestOverdueDate, today())} days late, since {formatDate(d.oldestOverdueDate)}
                      </T>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {d.balanceMinor > 0 ? (
                      <T variant="title" style={{ color: d.overdueMinor > 0 ? colors.danger : colors.text }}>
                        {money(d.balanceMinor)}
                      </T>
                    ) : null}
                    {d.overdueMinor > 0 ? (
                      <Badge label="Overdue" tone="danger" />
                    ) : d.balanceMinor > 0 ? (
                      <Badge label="Not due yet" tone="warn" />
                    ) : d.balanceMinor < 0 ? (
                      <Badge label={`Credit ${money(d.creditMinor)}`} tone="success" />
                    ) : (
                      <Badge label="Paid up" tone="success" />
                    )}
                  </View>
                </View>
              </Card>
            ))
          )}
        </>
      )}
    </Screen>
  );
}
