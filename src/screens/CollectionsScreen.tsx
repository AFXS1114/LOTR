import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { addMonths, currentPeriod, formatDate, formatPeriod } from '../domain/dates';
import { Payment } from '../types';
import { Card, EmptyState, ErrorView, LoadingView, Screen } from '../components/Layout';
import { T } from '../components/Text';
import { colors, radius, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Collections'>;

const METHOD: Record<Payment['method'], string> = {
  cash: 'Cash',
  bank: 'Bank transfer',
  ewallet: 'E-wallet',
  other: 'Other',
};

export default function CollectionsScreen({ route, navigation }: Props) {
  const { money } = useSettings();
  const [period, setPeriod] = useState(route.params?.period ?? currentPeriod());
  const { data, loading, error, refreshing, retry, refresh } = useFocusQuery(() =>
    repo.ledger.listPaymentsInMonth(period),
  );

  useEffect(() => {
    refresh();
  }, [period, refresh]);

  if (loading && !data) return <LoadingView label="Loading collection records…" />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;

  const records = data ?? [];
  const totalMinor = records.reduce((sum, p) => sum + p.amountMinor, 0);
  const isCurrent = period >= currentPeriod();

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View style={styles.summary}>
        <View style={styles.monthRow}>
          <Pressable
            onPress={() => setPeriod((p) => addMonths(p, -1))}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            style={styles.monthBtn}
          >
            <Ionicons name="chevron-back" size={20} color={colors.white} />
          </Pressable>
          <T variant="h2" tone="white">
            {formatPeriod(period)}
          </T>
          <Pressable
            onPress={() => !isCurrent && setPeriod((p) => addMonths(p, 1))}
            disabled={isCurrent}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={[styles.monthBtn, isCurrent && { opacity: 0.3 }]}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.white} />
          </Pressable>
        </View>
        <T variant="display" tone="white" style={{ marginTop: space.sm }}>
          {money(totalMinor)}
        </T>
        <T variant="caption" tone="white" style={{ opacity: 0.75, marginTop: 2 }}>
          {records.length === 0
            ? 'No payments recorded'
            : `${records.length} payment${records.length === 1 ? '' : 's'} collected`}
        </T>
      </View>

      {records.length === 0 ? (
        <Card>
          <EmptyState
            icon="cash-outline"
            title="No collections yet"
            message={`Payments recorded in ${formatPeriod(period)} will appear here.`}
          />
        </Card>
      ) : (
        records.map((p) => (
          <Card key={p.id} onPress={() => navigation.navigate('Ledger', { leaseId: p.leaseId })}>
            <View style={styles.row}>
              <View style={{ flex: 1, paddingRight: space.md }}>
                <T variant="title">{p.tenantName}</T>
                <T variant="caption" tone="muted">
                  {p.roomName} · {formatDate(p.paidAt)} · {METHOD[p.method]}
                </T>
                {p.note ? (
                  <T variant="caption" style={{ marginTop: 4 }}>
                    {p.note}
                  </T>
                ) : null}
              </View>
              <T variant="title" tone="success">
                {money(p.amountMinor)}
              </T>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    padding: space.xl,
    marginBottom: space.md,
    alignItems: 'center',
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  monthBtn: {
    padding: 6,
    borderRadius: radius.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
