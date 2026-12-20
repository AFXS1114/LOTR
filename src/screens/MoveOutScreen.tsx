import React, { useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { formatDate, parseISODate, today } from '../domain/dates';
import { Button } from '../components/Button';
import { confirm } from '../components/confirm';
import { DateField } from '../components/Fields';
import { Card, ErrorBanner, ErrorView, FormScreen, InfoBanner, KeyValue, LoadingView } from '../components/Layout';
import { T } from '../components/Text';

type Props = NativeStackScreenProps<RootStackParamList, 'MoveOut'>;

export default function MoveOutScreen({ route, navigation }: Props) {
  const { leaseId } = route.params;
  const { money } = useSettings();
  const toast = useToast();
  const { data, loading, error, retry } = useFocusQuery(() => repo.ledger.getLedger(leaseId));
  const [endDate, setEndDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return <ErrorView message="This lease no longer exists." onRetry={() => navigation.goBack()} />;

  const { lease, ledger } = data;
  if (lease.status === 'ended') {
    return <ErrorView message={`${lease.tenantName} already moved out on ${lease.endDate ? formatDate(lease.endDate) : 'an earlier date'}.`} onRetry={() => navigation.goBack()} />;
  }

  const doMoveOut = async () => {
    setSaving(true);
    setFormError(null);
    try {
      await repo.leases.moveOut(leaseId, endDate);
      toast(`${lease.tenantName} moved out of Room ${lease.roomName}`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const submit = () =>
    confirm({
      title: 'Confirm move-out?',
      message: `${lease.tenantName} will be moved out of Room ${lease.roomName} on ${formatDate(endDate)}. The room becomes available. This can’t be undone.`,
      confirmLabel: 'Move out',
      destructive: true,
      onConfirm: doMoveOut,
    });

  return (
    <FormScreen footer={<Button title="Move out" variant="danger" icon="log-out-outline" onPress={submit} loading={saving} />}>
      <ErrorBanner message={formError} />
      <Card>
        <T variant="h2">{lease.tenantName}</T>
        <T tone="muted" style={{ marginBottom: 8 }}>
          Room {lease.roomName} · since {formatDate(lease.startDate)}
        </T>
        <KeyValue label="Balance owed" value={money(Math.max(0, ledger.balanceMinor))} valueTone={ledger.balanceMinor > 0 ? 'danger' : 'success'} />
        <KeyValue label="Security deposit held" value={money(lease.depositMinor)} />
      </Card>
      {ledger.balanceMinor > 0 ? (
        <InfoBanner message={`${lease.tenantName} still owes ${money(ledger.balanceMinor)}. The balance stays under Dues after move-out, and you can keep recording payments.`} />
      ) : null}
      {lease.depositMinor > 0 ? (
        <InfoBanner tone="neutral" message="The deposit isn’t counted in the balance. Settle it with the tenant separately." />
      ) : null}
      <DateField label="Move-out date" value={endDate} onChange={setEndDate} minimumDate={parseISODate(lease.startDate)} maximumDate={new Date()} />
    </FormScreen>
  );
}
