import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { repo, errorMessage } from '../data';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { CURRENCIES, parseFixed2, toInputText } from '../domain/money';
import { Button } from '../components/Button';
import { MoneyField, SelectField, TextField } from '../components/Fields';
import { Card, ErrorBanner, ErrorView, FormScreen, LoadingView, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';

export default function SettingsScreen() {
  const { settings, reload } = useSettings();
  const toast = useToast();
  const { data: rooms, loading, error, retry } = useFocusQuery(() => repo.rooms.list());

  const [currency, setCurrency] = useState(settings.currencyCode);
  const [water, setWater] = useState(toInputText(settings.waterRateMinor));
  const [power, setPower] = useState(toInputText(settings.powerRateMinor));
  const [dueDay, setDueDay] = useState(String(settings.defaultDueDay));
  const [defaultRate, setDefaultRate] = useState(toInputText(settings.defaultRoomRateMinor));
  const [roomRates, setRoomRates] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Load room rates into editable text the first time (and when rooms are added elsewhere).
  useEffect(() => {
    if (!rooms) return;
    setRoomRates((prev) => {
      const next = { ...prev };
      for (const r of rooms) if (next[r.id] === undefined) next[r.id] = toInputText(r.monthlyRateMinor);
      return next;
    });
  }, [rooms]);

  if (loading && !rooms) return <LoadingView />;
  if (error && !rooms) return <ErrorView message={error} onRetry={retry} />;

  const symbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? settings.currencySymbol;

  const save = async () => {
    const next: Record<string, string> = {};
    const waterMinor = parseFixed2(water);
    const powerMinor = parseFixed2(power);
    const defaultMinor = parseFixed2(defaultRate);
    const day = Number(dueDay);
    if (waterMinor === null) next.water = 'Enter a rate like 25 or 25.50.';
    if (powerMinor === null) next.power = 'Enter a rate like 12 or 12.75.';
    if (defaultMinor === null) next.defaultRate = 'Enter an amount, or 0.';
    if (!Number.isInteger(day) || day < 1 || day > 28) next.dueDay = 'Use a day from 1 to 28.';
    const updates: { id: string; monthlyRateMinor: number }[] = [];
    for (const r of rooms ?? []) {
      const minor = parseFixed2(roomRates[r.id] ?? '');
      if (minor === null) next[`room_${r.id}`] = 'Enter a valid rate.';
      else updates.push({ id: r.id, monthlyRateMinor: minor });
    }
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length || waterMinor === null || powerMinor === null || defaultMinor === null) {
      setFormError('Some fields need fixing. Check the highlighted ones.');
      return;
    }
    setSaving(true);
    try {
      await repo.settings.update({
        currency_code: currency,
        water_rate_minor: waterMinor,
        power_rate_minor: powerMinor,
        default_due_day: day,
        default_room_rate_minor: defaultMinor,
      });
      await repo.rooms.setRates(updates);
      await reload();
      toast('Settings saved');
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen footer={<Button title="Save settings" icon="save-outline" onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />

      <SectionTitle title="Currency" />
      <SelectField
        label="Currency"
        value={currency}
        onChange={setCurrency}
        options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.symbol}  ${c.code}`, sublabel: c.name }))}
      />

      <SectionTitle title="Utility rates" />
      <MoneyField label="Water rate" value={water} onChangeText={setWater} prefix={symbol} suffix="per m³" error={errors.water} />
      <MoneyField label="Power rate" value={power} onChangeText={setPower} prefix={symbol} suffix="per kWh" error={errors.power} />

      <SectionTitle title="Billing" />
      <TextField label="Default rent due day" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" maxLength={2} error={errors.dueDay} helper="Day of the month, 1 to 28. Used when you move a tenant in." />

      <SectionTitle title="Room rates" />
      <MoneyField label="Rate for new rooms" value={defaultRate} onChangeText={setDefaultRate} prefix={symbol} suffix="per month" error={errors.defaultRate} />
      {rooms && rooms.length > 0 ? (
        <Card>
          <T variant="caption" tone="muted" style={{ marginBottom: 12 }}>
            Changing a rate applies to future move-ins. Current tenants keep the rent they agreed to.
          </T>
          {rooms.map((r) => (
            <View key={r.id}>
              <MoneyField
                label={`Room ${r.name}`}
                value={roomRates[r.id] ?? ''}
                onChangeText={(t) => setRoomRates((p) => ({ ...p, [r.id]: t }))}
                prefix={symbol}
                suffix="per month"
                error={errors[`room_${r.id}`]}
              />
            </View>
          ))}
        </Card>
      ) : (
        <T tone="muted">Rooms you add will show up here so you can set their rates in one place.</T>
      )}

      <SectionTitle title="About" />
      <T variant="caption" tone="muted">
        LOTR (Lords of the Rent) keeps all records on this device. Online sync is planned for a future update.
      </T>
    </FormScreen>
  );
}
