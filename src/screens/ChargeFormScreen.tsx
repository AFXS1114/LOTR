import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { addDays, formatPeriod, today } from '../domain/dates';
import { formatDecimal, parseFixed2, utilityAmount } from '../domain/money';
import { UTILITY } from '../domain/utilities';
import { MeterKind } from '../types';
import { Button } from '../components/Button';
import { DateField, MoneyField, Segmented, SelectField, TextField } from '../components/Fields';
import { Card, ErrorBanner, ErrorView, InfoBanner, KeyValue, LoadingView, FormScreen } from '../components/Layout';
import { colors, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ChargeForm'>;
type ChargeMode = 'power' | 'water' | 'other';

export default function ChargeFormScreen({ route, navigation }: Props) {
  const { leaseId } = route.params;
  const { settings, money } = useSettings();
  const toast = useToast();
  const { data: motherBills, loading, error, retry } = useFocusQuery(() => repo.motherBills.list());

  const [mode, setMode] = useState<ChargeMode>('power');
  const [selectedBillId, setSelectedBillId] = useState<Record<MeterKind, string | null>>({
    power: null,
    water: null,
  });
  const [consumed, setConsumed] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(addDays(today(), 7));
  const [errors, setErrors] = useState<{
    bill?: string;
    consumed?: string;
    description?: string;
    amount?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Default each utility to its latest recorded mother bill.
  useEffect(() => {
    if (!motherBills) return;
    setSelectedBillId((prev) => ({
      power: prev.power ?? motherBills.find((b) => b.kind === 'power')?.id ?? null,
      water: prev.water ?? motherBills.find((b) => b.kind === 'water')?.id ?? null,
    }));
  }, [motherBills]);

  if (loading && !motherBills) return <LoadingView />;
  if (error && !motherBills) return <ErrorView message={error} onRetry={retry} />;

  const kind: MeterKind | null = mode === 'other' ? null : mode;
  const billsForKind = kind ? (motherBills ?? []).filter((b) => b.kind === kind) : [];
  const activeBill = kind ? billsForKind.find((b) => b.id === selectedBillId[kind]) ?? billsForKind[0] ?? null : null;
  const unit = kind ? UTILITY[kind].unit : '';
  const label = kind ? UTILITY[kind].label : '';

  const consumedX100 = kind ? parseFixed2(consumed) : null;
  const computedMinor =
    kind && activeBill && consumedX100 !== null && consumedX100 > 0
      ? utilityAmount(consumedX100, activeBill.rateMinor)
      : null;

  const switchMode = (next: ChargeMode) => {
    setMode(next);
    setErrors({});
    setFormError(null);
  };

  const save = async () => {
    const next: typeof errors = {};
    let minor: number | null = null;
    let finalDescription = description.trim();
    let period: string | undefined;

    if (mode === 'other') {
      if (!finalDescription) next.description = 'Say what this charge is for.';
      minor = parseFixed2(amount);
      if (minor === null || minor <= 0) next.amount = 'Enter an amount more than zero.';
    } else {
      if (!activeBill) next.bill = `Record a ${label.toLowerCase()} mother bill in Settings first.`;
      const cX100 = parseFixed2(consumed);
      if (cX100 === null || cX100 <= 0) next.consumed = `Enter ${unit} consumed more than zero.`;
      if (activeBill && cX100 !== null && cX100 > 0) {
        minor = utilityAmount(cX100, activeBill.rateMinor);
        if (minor <= 0) next.consumed = 'Computed charge must be more than zero.';
        period = activeBill.period;
        finalDescription = `${label}, ${formatPeriod(activeBill.period)} (${formatDecimal(cX100)} ${unit} @ ${money(activeBill.rateMinor)}/${unit})`;
      }
    }

    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length || minor === null) return;

    setSaving(true);
    try {
      await repo.ledger.addCharge({
        leaseId,
        type: mode,
        period,
        description: finalDescription,
        amountMinor: minor,
        dueDate,
      });
      toast(`Charge of ${money(minor)} added`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen footer={<Button title="Add charge" onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />

      <Segmented
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'power', label: 'Power' },
          { value: 'water', label: 'Water' },
          { value: 'other', label: 'Specify' },
        ]}
      />

      {mode === 'other' ? (
        <>
          <TextField
            label="What is it for?"
            value={description}
            onChangeText={setDescription}
            error={errors.description}
            placeholder="e.g. Repair of broken window"
          />
          <MoneyField
            label="Amount"
            value={amount}
            onChangeText={setAmount}
            prefix={settings.currencySymbol}
            error={errors.amount}
          />
        </>
      ) : (
        <>
          {billsForKind.length === 0 ? (
            <InfoBanner
              message={`No ${label.toLowerCase()} mother bill records yet. Add one in Settings → Manage mother bill records.`}
            />
          ) : null}
          <SelectField
            label={`Mother ${label.toLowerCase()} bill month`}
            value={activeBill?.id ?? null}
            onChange={(id) => {
              if (kind) setSelectedBillId((p) => ({ ...p, [kind]: id }));
            }}
            options={billsForKind.map((b) => ({
              value: b.id,
              label: `${formatPeriod(b.period)} — ${money(b.rateMinor)} / ${unit}`,
              sublabel: `Mother consumption: ${formatDecimal(b.consumedX100)} ${unit}`,
            }))}
            error={errors.bill}
            emptyText={`No ${label.toLowerCase()} mother bill records found.`}
          />
          <TextField
            label={`${unit} consumed`}
            value={consumed}
            onChangeText={setConsumed}
            keyboardType="decimal-pad"
            placeholder={`e.g. ${mode === 'power' ? '50' : '10'}`}
            error={errors.consumed}
          />
          {activeBill && computedMinor !== null && consumedX100 !== null ? (
            <Card style={styles.previewCard}>
              <KeyValue label={`Mother rate (${formatPeriod(activeBill.period)})`} value={`${money(activeBill.rateMinor)} / ${unit}`} />
              <KeyValue label="Consumption" value={`${formatDecimal(consumedX100)} ${unit}`} />
              <KeyValue label="Total charge" value={money(computedMinor)} />
            </Card>
          ) : null}
        </>
      )}

      <DateField label="Due date" value={dueDate} onChange={setDueDate} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    backgroundColor: colors.surface,
    marginBottom: space.md,
  },
});
