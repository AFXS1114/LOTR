import React, { useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { addDays, today } from '../domain/dates';
import { parseFixed2 } from '../domain/money';
import { Button } from '../components/Button';
import { DateField, MoneyField, TextField } from '../components/Fields';
import { ErrorBanner, FormScreen } from '../components/Layout';

type Props = NativeStackScreenProps<RootStackParamList, 'ChargeForm'>;

/** One-off charge such as a repair, a late fee, or a lost key. */
export default function ChargeFormScreen({ route, navigation }: Props) {
  const { leaseId } = route.params;
  const { settings, money } = useSettings();
  const toast = useToast();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(addDays(today(), 7));
  const [errors, setErrors] = useState<{ description?: string; amount?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const next: typeof errors = {};
    if (!description.trim()) next.description = 'Say what this charge is for.';
    const minor = parseFixed2(amount);
    if (minor === null || minor <= 0) next.amount = 'Enter an amount more than zero.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length || minor === null) return;
    setSaving(true);
    try {
      await repo.ledger.addCharge({ leaseId, description, amountMinor: minor, dueDate });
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
      <TextField label="What is it for?" value={description} onChangeText={setDescription} error={errors.description} placeholder="e.g. Repair of broken window" />
      <MoneyField label="Amount" value={amount} onChangeText={setAmount} prefix={settings.currencySymbol} error={errors.amount} />
      <DateField label="Due date" value={dueDate} onChange={setDueDate} />
    </FormScreen>
  );
}
