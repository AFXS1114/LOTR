import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { repo, errorMessage } from '../data';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../context/Settings';
import { useToast } from '../context/Toast';
import { currentPeriod, formatPeriod } from '../domain/dates';
import { formatDecimal, parseFixed2, toInputText } from '../domain/money';
import { UTILITY } from '../domain/utilities';
import { MeterReading } from '../types';
import { Button } from '../components/Button';
import { MoneyField, TextField } from '../components/Fields';
import { Card, ErrorBanner, FormScreen, LoadingView, SectionTitle } from '../components/Layout';
import { T } from '../components/Text';
import { colors, space } from '../theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'RoomForm'>;

export default function RoomFormScreen({ route, navigation }: Props) {
  const roomId = route.params?.roomId;
  const { settings } = useSettings();
  const toast = useToast();
  const [loading, setLoading] = useState(!!roomId);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [rate, setRate] = useState(settings.defaultRoomRateMinor ? toInputText(settings.defaultRoomRateMinor) : '');
  const [notes, setNotes] = useState('');
  const [hasWaterSubmeter, setHasWaterSubmeter] = useState(false);
  const [hasPowerSubmeter, setHasPowerSubmeter] = useState(false);
  const [waterReading, setWaterReading] = useState('');
  const [powerReading, setPowerReading] = useState('');
  const [existingWater, setExistingWater] = useState<MeterReading | null>(null);
  const [existingPower, setExistingPower] = useState<MeterReading | null>(null);
  const [errors, setErrors] = useState<{
    name?: string;
    rate?: string;
    waterReading?: string;
    powerReading?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) return;
    Promise.all([
      repo.rooms.get(roomId),
      repo.readings.latest(roomId, 'water'),
      repo.readings.latest(roomId, 'power'),
    ])
      .then(([r, latestWater, latestPower]) => {
        if (!r) return setFormError('This room no longer exists.');
        setName(r.name);
        setRate(toInputText(r.monthlyRateMinor));
        setNotes(r.notes);
        setHasWaterSubmeter(r.hasWaterSubmeter);
        setHasPowerSubmeter(r.hasPowerSubmeter);
        setExistingWater(latestWater);
        setExistingPower(latestPower);
      })
      .catch((e) => setFormError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [roomId]);

  const save = async () => {
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Enter a room name or number.';
    const rateMinor = parseFixed2(rate);
    if (rateMinor === null) next.rate = 'Enter the monthly rate, e.g. 3500 or 3500.50.';

    let waterX100: number | null = null;
    if (hasWaterSubmeter && !existingWater && waterReading.trim()) {
      waterX100 = parseFixed2(waterReading);
      if (waterX100 === null) next.waterReading = 'Enter a number, e.g. 125 or 125.5.';
    }

    let powerX100: number | null = null;
    if (hasPowerSubmeter && !existingPower && powerReading.trim()) {
      powerX100 = parseFixed2(powerReading);
      if (powerX100 === null) next.powerReading = 'Enter a number, e.g. 1450 or 1450.5.';
    }

    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length || rateMinor === null) return;

    setSaving(true);
    try {
      const input = {
        name,
        monthlyRateMinor: rateMinor,
        notes,
        hasWaterSubmeter,
        hasPowerSubmeter,
      };
      let targetRoomId = roomId;
      if (roomId) {
        await repo.rooms.update(roomId, input);
      } else {
        const created = await repo.rooms.create(input);
        targetRoomId = created.id;
      }

      if (targetRoomId && (waterX100 !== null || powerX100 !== null)) {
        await repo.readings.record({
          roomId: targetRoomId,
          period: currentPeriod(),
          waterX100,
          powerX100,
        });
      }

      toast(roomId ? 'Room updated' : `Room ${name.trim()} added`);
      navigation.goBack();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingView />;

  return (
    <FormScreen footer={<Button title={roomId ? 'Save changes' : 'Add room'} onPress={save} loading={saving} />}>
      <ErrorBanner message={formError} />
      <TextField label="Room name or number" value={name} onChangeText={setName} error={errors.name} placeholder="e.g. 101 or Room A" autoCapitalize="words" />
      <MoneyField
        label="Monthly rate"
        value={rate}
        onChangeText={setRate}
        error={errors.rate}
        prefix={settings.currencySymbol}
        helper={roomId ? 'Applies to future move-ins. Current tenants keep their agreed rent.' : undefined}
      />

      <SectionTitle title="Utility submeters" />
      <Card>
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <T variant="title">Water submeter</T>
            <T variant="caption" tone="muted">
              Track water consumption ({UTILITY.water.unit}) for this room
            </T>
          </View>
          <Switch
            value={hasWaterSubmeter}
            onValueChange={setHasWaterSubmeter}
            trackColor={{ false: colors.border, true: colors.ink }}
            thumbColor={colors.white}
          />
        </View>
        {hasWaterSubmeter ? (
          existingWater ? (
            <T variant="caption" tone="muted" style={styles.existingNote}>
              Latest water reading: {formatDecimal(existingWater.readingX100)} {UTILITY.water.unit} ({formatPeriod(existingWater.period)})
            </T>
          ) : (
            <View style={styles.readingWrap}>
              <TextField
                label={`Current water reading (${UTILITY.water.unit})`}
                value={waterReading}
                onChangeText={setWaterReading}
                keyboardType="decimal-pad"
                placeholder="Optional — e.g. 125.5"
                error={errors.waterReading}
                helper="Saved as the starting reading. Billing begins on the next reading."
              />
            </View>
          )
        ) : null}

        <View style={styles.divider} />

        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <T variant="title">Power submeter</T>
            <T variant="caption" tone="muted">
              Track power consumption ({UTILITY.power.unit}) for this room
            </T>
          </View>
          <Switch
            value={hasPowerSubmeter}
            onValueChange={setHasPowerSubmeter}
            trackColor={{ false: colors.border, true: colors.ink }}
            thumbColor={colors.white}
          />
        </View>
        {hasPowerSubmeter ? (
          existingPower ? (
            <T variant="caption" tone="muted" style={styles.existingNote}>
              Latest power reading: {formatDecimal(existingPower.readingX100)} {UTILITY.power.unit} ({formatPeriod(existingPower.period)})
            </T>
          ) : (
            <View style={styles.readingWrap}>
              <TextField
                label={`Current power reading (${UTILITY.power.unit})`}
                value={powerReading}
                onChangeText={setPowerReading}
                keyboardType="decimal-pad"
                placeholder="Optional — e.g. 1450.5"
                error={errors.powerReading}
                helper="Saved as the starting reading. Billing begins on the next reading."
              />
            </View>
          )
        ) : null}
      </Card>

      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Floor, size, inclusions…" />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  toggleText: { flex: 1 },
  readingWrap: { marginTop: space.md },
  existingNote: { marginTop: space.sm },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: space.md,
  },
});
