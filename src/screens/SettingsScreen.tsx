import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { repo, errorMessage } from '../data';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { currentPeriod, formatPeriod } from '../domain/dates';
import { CURRENCIES, formatDecimal, formatMoney, parseFixed2, toInputText } from '../domain/money';
import { UTILITY } from '../domain/utilities';
import { MeterKind, MotherBill } from '../types';
import { Button } from '../components/Button';
import { confirm } from '../components/confirm';
import { MoneyField, SelectField, TextField } from '../components/Fields';
import { Card, ErrorBanner, ErrorView, FormScreen, KeyValue, LoadingView, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';
import { colors, space } from '../theme/theme';

const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

function getYearOptions() {
  const cur = new Date().getFullYear();
  return [cur - 2, cur - 1, cur, cur + 1].map((y) => ({ value: String(y), label: String(y) }));
}

export default function SettingsScreen() {
  const { settings, reload } = useSettings();
  const toast = useToast();
  const { data, loading, error, retry, refresh } = useFocusQuery(async () => {
    const [rooms, motherBills] = await Promise.all([repo.rooms.list(), repo.motherBills.list()]);
    return { rooms, motherBills };
  });

  const [currency, setCurrency] = useState(settings.currencyCode);
  const [water, setWater] = useState(toInputText(settings.waterRateMinor));
  const [power, setPower] = useState(toInputText(settings.powerRateMinor));
  const [dueDay, setDueDay] = useState(String(settings.defaultDueDay));
  const [defaultRate, setDefaultRate] = useState(toInputText(settings.defaultRoomRateMinor));
  const [roomRates, setRoomRates] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal state for recording mother consumption
  const [modalKind, setModalKind] = useState<MeterKind | null>(null);
  const [modalYear, setModalYear] = useState(() => currentPeriod().slice(0, 4));
  const [modalMonth, setModalMonth] = useState(() => currentPeriod().slice(5, 7));
  const [modalConsumed, setModalConsumed] = useState('');
  const [modalRate, setModalRate] = useState('');
  const [modalErrors, setModalErrors] = useState<{ consumed?: string; rate?: string }>({});
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSaving, setModalSaving] = useState(false);

  const rooms = data?.rooms;
  const motherBills = data?.motherBills ?? [];

  // Load room rates into editable text the first time (and when rooms are added elsewhere).
  useEffect(() => {
    if (!rooms) return;
    setRoomRates((prev) => {
      const next = { ...prev };
      for (const r of rooms) if (next[r.id] === undefined) next[r.id] = toInputText(r.monthlyRateMinor);
      return next;
    });
  }, [rooms]);

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;

  const symbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? settings.currencySymbol;

  const openModal = (kind: MeterKind) => {
    const nowP = currentPeriod();
    setModalKind(kind);
    setModalYear(nowP.slice(0, 4));
    setModalMonth(nowP.slice(5, 7));
    setModalConsumed('');
    setModalRate('');
    setModalErrors({});
    setModalError(null);
  };

  const saveMotherRecord = async () => {
    if (!modalKind) return;
    const next: typeof modalErrors = {};
    const consumedX100 = parseFixed2(modalConsumed);
    const rateMinor = parseFixed2(modalRate);
    if (consumedX100 === null || consumedX100 <= 0) next.consumed = 'Enter consumption > 0.';
    if (rateMinor === null || rateMinor <= 0) next.rate = 'Enter rate > 0.';
    setModalErrors(next);
    setModalError(null);
    if (Object.keys(next).length || consumedX100 === null || rateMinor === null) return;

    setModalSaving(true);
    try {
      const period = `${modalYear}-${modalMonth}`;
      await repo.motherBills.upsert({ kind: modalKind, period, consumedX100, rateMinor });
      const latest = await repo.motherBills.latest(modalKind);
      if (latest) {
        if (modalKind === 'water') setWater(toInputText(latest.rateMinor));
        else setPower(toInputText(latest.rateMinor));
      }
      await reload();
      await refresh();
      toast(`${UTILITY[modalKind].label} mother bill saved for ${formatPeriod(period)}`);
      setModalKind(null);
    } catch (e) {
      setModalError(errorMessage(e));
    } finally {
      setModalSaving(false);
    }
  };

  const deleteMotherRecord = (bill: MotherBill) =>
    confirm({
      title: 'Delete mother bill record?',
      message: `${UTILITY[bill.kind].label} — ${formatPeriod(bill.period)}`,
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: async () => {
        try {
          await repo.motherBills.remove(bill.id);
          await refresh();
          toast('Record deleted');
        } catch (e) {
          toast(errorMessage(e), 'error');
        }
      },
    });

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

  const renderMotherSection = (kind: MeterKind) => {
    const { label, unit } = UTILITY[kind];
    const records = motherBills.filter((b) => b.kind === kind);
    return (
      <Card>
        <T variant="title" style={{ marginBottom: 4 }}>
          {label} mother bill
        </T>
        <T variant="caption" tone="muted" style={{ marginBottom: space.md }}>
          Record the {unit} consumed and rate per {unit} from your monthly mother bill.
        </T>
        <Button
          title="Record mother consumption"
          variant="secondary"
          icon="add-circle-outline"
          onPress={() => openModal(kind)}
        />
        {records.length > 0 ? (
          <View style={styles.recordsList}>
            {records.map((b) => (
              <View key={b.id} style={styles.recordRow}>
                <View style={{ flex: 1 }}>
                  <KeyValue
                    label={formatPeriod(b.period)}
                    value={`${formatDecimal(b.consumedX100)} ${unit} · ${formatMoney(b.rateMinor, symbol)}/${unit}`}
                  />
                </View>
                <Pressable onPress={() => deleteMotherRecord(b)} hitSlop={10} accessibilityLabel="Delete record" style={{ marginLeft: 8 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <T variant="caption" tone="muted" style={{ marginTop: space.md }}>
            No {label.toLowerCase()} mother bill records yet.
          </T>
        )}
      </Card>
    );
  };

  const modalUnit = modalKind ? UTILITY[modalKind].unit : '';
  const modalLabel = modalKind ? UTILITY[modalKind].label : '';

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

      <SectionTitle title="Manage mother bill records" />
      {renderMotherSection('power')}
      {renderMotherSection('water')}

      <SectionTitle title="Default utility rates" />
      <MoneyField label="Power rate" value={power} onChangeText={setPower} prefix={symbol} suffix="per kWh" error={errors.power} helper="Used when recording meter readings. Auto-updates from the latest mother bill." />
      <MoneyField label="Water rate" value={water} onChangeText={setWater} prefix={symbol} suffix="per m³" error={errors.water} helper="Used when recording meter readings. Auto-updates from the latest mother bill." />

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
                label={r.name}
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
        RentApp keeps all records on this device. Online sync is planned for a future update.
      </T>

      <Modal
        visible={modalKind !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setModalKind(null)}
      >
        <KeyboardAvoidingView style={styles.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModalKind(null)} />
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false}>
              <T variant="h2" style={{ marginBottom: space.sm }}>
                Record mother {modalLabel.toLowerCase()} consumption
              </T>
              <ErrorBanner message={modalError} />
              <T variant="caption" tone="muted" style={{ marginBottom: space.xs, fontWeight: '600' }}>
                For the month of
              </T>
              <View style={styles.row}>
                <View style={styles.half}>
                  <SelectField label="Month" value={modalMonth} onChange={setModalMonth} options={MONTHS} />
                </View>
                <View style={styles.half}>
                  <SelectField label="Year" value={modalYear} onChange={setModalYear} options={getYearOptions()} />
                </View>
              </View>
              <View style={styles.row}>
                <View style={styles.half}>
                  <TextField
                    label={`${modalUnit} consumed`}
                    value={modalConsumed}
                    onChangeText={setModalConsumed}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 1000"
                    error={modalErrors.consumed}
                  />
                </View>
                <View style={styles.half}>
                  <MoneyField
                    label={`Rate per ${modalUnit}`}
                    value={modalRate}
                    onChangeText={setModalRate}
                    prefix={symbol}
                    placeholder="e.g. 20.00"
                    error={modalErrors.rate}
                  />
                </View>
              </View>
              <View style={styles.modalActions}>
                <View style={styles.half}>
                  <Button title="Cancel" variant="secondary" onPress={() => setModalKind(null)} />
                </View>
                <View style={styles.half}>
                  <Button title="Save" onPress={saveMotherRecord} loading={modalSaving} />
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.md,
  },
  half: { flex: 1 },
  recordsList: {
    marginTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: space.xs,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10,20,40,0.45)',
    justifyContent: 'center',
    padding: space.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    padding: space.lg,
    borderRadius: 20,
    maxHeight: '90%',
  },
  modalActions: {
    flexDirection: 'row',
    gap: space.md,
    marginTop: space.sm,
  },
});
