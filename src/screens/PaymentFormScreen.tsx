import React, { useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { today } from '../domain/dates';
import { parseFixed2, toInputText } from '../domain/money';
import { PaymentMethod } from '../types';
import { Button } from '../components/Button';
import { DateField, MoneyField, Segmented, TextField } from '../components/Fields';
import { Card, ErrorBanner, ErrorView, FormScreen, KeyValue, LoadingView } from '../components/Layout';
import { T } from '../components/Text';

type Props = NativeStackScreenProps<RootStackParamList, 'PaymentForm'>;

export default function PaymentFormScreen({ route, navigation }: Props) {
  const { leaseId } = route.params;
  const { settings, money } = useSettings();
  const toast = useToast();
  const { data, loading, error, retry } = useFocusQuery(() => repo.ledger.getLedger(leaseId));
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(today());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data) return <ErrorView message="This lease no longer exists." onRetry={() => navigation.goBack()} />;

  const { lease, ledger } = data;
  const owed = Math.max(0, ledger.balanceMinor);

  const save = async () => {
    const minor = parseFixed2(amount);
    setFormError(null);
    if (minor === null || minor <= 0) {
      setAmountError('Enter the amount received, more than zero.');
      return;
    }
    setAmountError(null);
    setSaving(true);
    try {
      await repo.ledger.addPayment({ leaseId, amountMinor: minor, paidAt, method, note });
      toast(`Payment of ${money(minor)} recorded`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen footer={<Button title="Save payment" icon="checkmark-circle-outline" onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />
      <Card>
        <T variant="h2">{lease.tenantName}</T>
        <T tone="muted" style={{ marginBottom: 8 }}>
          Room {lease.roomName}
        </T>
        <KeyValue label="Balance owed" value={money(owed)} valueTone={owed > 0 ? 'danger' : 'success'} />
        {owed > 0 ? <Button title={`Fill in ${money(owed)}`} variant="ghost" onPress={() => setAmount(toInputText(owed))} /> : null}
      </Card>
      <MoneyField label="Amount received" value={amount} onChangeText={setAmount} prefix={settings.currencySymbol} error={amountError} />
      <DateField label="Date received" value={paidAt} onChange={setPaidAt} maximumDate={new Date()} />
      <T variant="caption" tone="muted" style={{ marginBottom: 6, fontWeight: '600' }}>
        Paid by
      </T>
      <Segmented
        value={method}
        onChange={setMethod}
        options={[
          { value: 'cash', label: 'Cash' },
          { value: 'bank', label: 'Bank' },
          { value: 'ewallet', label: 'E-wallet' },
          { value: 'other', label: 'Other' },
        ]}
      />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="Reference number, which month, etc." />
    </FormScreen>
  );
}
