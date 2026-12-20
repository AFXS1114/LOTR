import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { ChargeStatus, LedgerCharge } from '../domain/billing';
import { formatDate } from '../domain/dates';
import { Payment } from '../types';
import { Button } from '../components/Button';
import { confirm } from '../components/confirm';
import { Badge, Card, EmptyState, ErrorView, KeyValue, LoadingView, Screen, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';
import { colors } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Ledger'>;

const STATUS: Record<ChargeStatus, { label: string; tone: 'success' | 'danger' | 'warn' | 'neutral' }> = {
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partly paid', tone: 'warn' },
  overdue: { label: 'Overdue', tone: 'danger' },
  due: { label: 'Due', tone: 'neutral' },
};
const METHOD: Record<Payment['method'], string> = { cash: 'Cash', bank: 'Bank transfer', ewallet: 'E-wallet', other: 'Other' };

export default function LedgerScreen({ route, navigation }: Props) {
  const { leaseId } = route.params;
  const { money } = useSettings();
  const toast = useToast();
  const { data, loading, error, retry, refresh } = useFocusQuery(() => repo.ledger.getLedger(leaseId));

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return <ErrorView message="This lease no longer exists." onRetry={() => navigation.goBack()} />;

  const { lease, ledger, payments } = data;
  const newestFirst = [...ledger.charges].sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      toast(ok);
      await refresh();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const removeCharge = (c: LedgerCharge) =>
    confirm({
      title: 'Delete this charge?',
      message: `${c.description} (${money(c.amountMinor)}) will be removed from the tenant’s dues.`,
      confirmLabel: 'Delete charge',
      destructive: true,
      onConfirm: () => run(() => repo.ledger.removeCharge(c.id), 'Charge deleted'),
    });

  const removePayment = (p: Payment) =>
    confirm({
      title: 'Delete this payment?',
      message: `The ${money(p.amountMinor)} payment on ${formatDate(p.paidAt)} will be removed and the balance will go back up.`,
      confirmLabel: 'Delete payment',
      destructive: true,
      onConfirm: () => run(() => repo.ledger.removePayment(p.id), 'Payment deleted'),
    });

  return (
    <Screen>
      <Card>
        <T variant="h1">{lease.tenantName}</T>
        <T tone="muted" style={{ marginBottom: 8 }}>
          Room {lease.roomName} · {lease.status === 'ended' && lease.endDate ? `moved out ${formatDate(lease.endDate)}` : `since ${formatDate(lease.startDate)}`}
        </T>
        <KeyValue label="Total billed" value={money(ledger.totalChargedMinor)} />
        <KeyValue label="Total paid" value={money(ledger.totalPaidMinor)} />
        <KeyValue
          label={ledger.balanceMinor < 0 ? 'Credit' : 'Balance owed'}
          value={money(Math.abs(ledger.balanceMinor))}
          valueTone={ledger.balanceMinor > 0 ? 'danger' : 'success'}
        />
        {ledger.overdueMinor > 0 ? <KeyValue label="Of which overdue" value={money(ledger.overdueMinor)} valueTone="danger" /> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Record payment" icon="cash-outline" style={{ flex: 1 }} onPress={() => navigation.navigate('PaymentForm', { leaseId })} />
        <Button title="Add charge" icon="add-circle-outline" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('ChargeForm', { leaseId })} />
      </View>

      <SectionTitle title="Charges" />
      {newestFirst.length === 0 ? (
        <Card>
          <EmptyState icon="receipt-outline" title="No charges yet" message="Rent and utility bills will appear here." />
        </Card>
      ) : (
        newestFirst.map((c) => (
          <Card key={c.id}>
            <View style={styles.row}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <T variant="title">{c.description}</T>
                <T variant="caption" tone="muted">
                  Due {formatDate(c.dueDate)}
                </T>
                {c.status === 'partial' || c.status === 'overdue' ? (
                  <T variant="caption" tone={c.status === 'overdue' ? 'danger' : 'warn'}>
                    {money(c.remainingMinor)} left of {money(c.amountMinor)}
                  </T>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <T variant="title">{money(c.amountMinor)}</T>
                <Badge label={STATUS[c.status].label} tone={STATUS[c.status].tone} />
              </View>
              {c.type === 'other' ? (
                <Pressable onPress={() => removeCharge(c)} hitSlop={10} accessibilityLabel="Delete charge" style={{ marginLeft: 12 }}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>
          </Card>
        ))
      )}

      <SectionTitle title="Payments" />
      {payments.length === 0 ? (
        <Card>
          <T tone="muted">No payments recorded yet.</T>
        </Card>
      ) : (
        payments.map((p) => (
          <Card key={p.id}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <T variant="title">{money(p.amountMinor)}</T>
                <T variant="caption" tone="muted">
                  {formatDate(p.paidAt)} · {METHOD[p.method]}
                </T>
                {p.note ? <T variant="caption">{p.note}</T> : null}
              </View>
              <Pressable onPress={() => removePayment(p)} hitSlop={10} accessibilityLabel="Delete payment">
                <Ionicons name="trash-outline" size={20} color={colors.danger} />
              </Pressable>
            </View>
          </Card>
        ))
      )}
      <T variant="caption" tone="muted" style={{ marginTop: 8 }}>
        Payments are applied to the oldest unpaid charge first.
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
