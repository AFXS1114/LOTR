import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { addMonths, currentPeriod, formatPeriod } from '../domain/dates';
import { formatDecimal, parseFixed2, utilityAmount } from '../domain/money';
import { UTILITY } from '../domain/utilities';
import { MeterKind, MeterReading } from '../types';
import { Button } from '../components/Button';
import { confirm } from '../components/confirm';
import { TextField } from '../components/Fields';
import { Card, ErrorBanner, ErrorView, InfoBanner, KeyValue, LoadingView, Screen, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';
import { colors, radius, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'MeterReading'>;

export default function MeterReadingScreen({ route }: Props) {
  const { roomId } = route.params;
  const { money, settings } = useSettings();
  const toast = useToast();
  const [period, setPeriod] = useState(currentPeriod());
  const [water, setWater] = useState('');
  const [power, setPower] = useState('');
  const [errors, setErrors] = useState<{ water?: string; power?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, loading, error, retry, refresh } = useFocusQuery(async () => {
    const [room, readings, leases] = await Promise.all([
      repo.rooms.get(roomId),
      repo.readings.listForRoom(roomId),
      repo.leases.listForRoom(roomId),
    ]);
    return { room, readings, hasTenant: leases.some((l) => l.status === 'active') };
  });

  if (loading && !data) return <LoadingView />;
  if (error && !data) return <ErrorView message={error} onRetry={retry} />;
  if (!data || !data.room) return null;

  const latest = (kind: MeterKind) => data.readings.find((r) => r.kind === kind) ?? null;

  const save = async () => {
    const next: typeof errors = {};
    let waterX100: number | null = null;
    let powerX100: number | null = null;
    if (water.trim()) {
      waterX100 = parseFixed2(water);
      if (waterX100 === null) next.water = 'Enter a number, e.g. 125 or 125.5.';
    }
    if (power.trim()) {
      powerX100 = parseFixed2(power);
      if (powerX100 === null) next.power = 'Enter a number, e.g. 1450 or 1450.5.';
    }
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    if (waterX100 === null && powerX100 === null) {
      setFormError('Enter at least one meter reading.');
      return;
    }
    setSaving(true);
    try {
      const res = await repo.readings.record({ roomId, period, waterX100, powerX100 });
      const total = res.billed.reduce((s, b) => s + b.amountMinor, 0);
      toast(
        res.billed.length
          ? `Saved. Billed ${money(total)} to the tenant.`
          : res.baselines.length
            ? 'Saved as the starting reading. Billing begins next month.'
            : 'Reading saved.',
      );
      setWater('');
      setPower('');
      await refresh();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const removeReading = (r: MeterReading) =>
    confirm({
      title: 'Delete this reading?',
      message: `${UTILITY[r.kind].label}, ${formatPeriod(r.period)}. Any bill created from it will be removed too.`,
      confirmLabel: 'Delete reading',
      destructive: true,
      onConfirm: async () => {
        try {
          await repo.readings.remove(r.id);
          toast('Reading deleted');
          await refresh();
        } catch (e) {
          toast(errorMessage(e), 'error');
        }
      },
    });

  const meter = (kind: MeterKind, text: string, setText: (s: string) => void, err?: string) => {
    const { label, unit } = UTILITY[kind];
    const last = latest(kind);
    const rate = kind === 'water' ? settings.waterRateMinor : settings.powerRateMinor;
    const cur = parseFixed2(text);
    let preview: string | null = null;
    if (cur !== null) {
      if (!last) preview = 'First reading: saved as the starting point. Nothing is billed.';
      else if (cur < last.readingX100) preview = null;
      else preview = `Used ${formatDecimal(cur - last.readingX100)} ${unit} × ${money(rate)} = ${money(utilityAmount(cur - last.readingX100, rate))}`;
    }
    return (
      <Card>
        <T variant="title">{label} meter</T>
        <T variant="caption" tone="muted" style={{ marginBottom: space.md }}>
          {last
            ? `Last reading: ${formatDecimal(last.readingX100)} ${unit} (${formatPeriod(last.period)})`
            : 'No earlier reading. The first one becomes the starting point.'}
        </T>
        <TextField
          label={`Current reading (${unit})`}
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          placeholder="Leave empty to skip"
          error={err}
        />
        {preview ? <T tone="success">{preview}</T> : null}
      </Card>
    );
  };

  const hasAnySubmeter = data.room.hasWaterSubmeter || data.room.hasPowerSubmeter;
  const zeroRate =
    (data.room.hasWaterSubmeter && settings.waterRateMinor === 0) ||
    (data.room.hasPowerSubmeter && settings.powerRateMinor === 0);
  const newestIds = new Set((['water', 'power'] as const).map((k) => latest(k)?.id));

  return (
    <Screen>
      <T variant="h1">Room {data.room.name}</T>

      <View style={styles.stepper}>
        <Pressable onPress={() => setPeriod(addMonths(period, -1))} hitSlop={10} accessibilityLabel="Previous month">
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <T variant="h2">{formatPeriod(period)}</T>
        <Pressable
          onPress={() => setPeriod(addMonths(period, 1))}
          disabled={period >= currentPeriod()}
          hitSlop={10}
          accessibilityLabel="Next month"
          style={{ opacity: period >= currentPeriod() ? 0.25 : 1 }}
        >
          <Ionicons name="chevron-forward" size={26} color={colors.ink} />
        </Pressable>
      </View>

      {!hasAnySubmeter ? (
        <InfoBanner message="No water or power submeter is enabled for this room. Edit the room to enable submeters." tone="neutral" />
      ) : null}
      {hasAnySubmeter && !data.hasTenant ? <InfoBanner message="This room is vacant. Readings are saved, but nothing is billed." tone="neutral" /> : null}
      {zeroRate ? <InfoBanner message="A water or power rate is still zero. Set your rates in Settings, or those readings will bill ₱0." /> : null}
      <ErrorBanner message={formError} />

      {data.room.hasWaterSubmeter ? meter('water', water, setWater, errors.water) : null}
      {data.room.hasPowerSubmeter ? meter('power', power, setPower, errors.power) : null}
      {hasAnySubmeter ? <Button title="Save readings" icon="save-outline" onPress={save} loading={saving} /> : null}

      <SectionTitle title="History" />
      {data.readings.length === 0 ? (
        <Card>
          <T tone="muted">Saved readings will appear here.</T>
        </Card>
      ) : (
        <Card>
          {data.readings.map((r) => (
            <View key={r.id} style={styles.historyRow}>
              <View style={{ flex: 1 }}>
                <KeyValue
                  label={`${UTILITY[r.kind].label}, ${formatPeriod(r.period)}`}
                  value={
                    r.isBaseline
                      ? `${formatDecimal(r.readingX100)} ${UTILITY[r.kind].unit} (start)`
                      : `${formatDecimal(r.consumptionX100)} ${UTILITY[r.kind].unit} · ${money(r.amountMinor)}`
                  }
                />
              </View>
              {newestIds.has(r.id) ? (
                <Pressable onPress={() => removeReading(r)} hitSlop={10} accessibilityLabel="Delete reading" style={{ marginLeft: 8 }}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.md,
    marginVertical: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  historyRow: { flexDirection: 'row', alignItems: 'center' },
});
