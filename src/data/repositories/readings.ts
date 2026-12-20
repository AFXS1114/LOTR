import { MeterKind, MeterReading } from '../../types';
import { addDays, currentPeriod, formatPeriod, today } from '../../domain/dates';
import { formatDecimal, utilityAmount } from '../../domain/money';
import { UTILITY, UTILITY_DUE_DAYS } from '../../domain/utilities';
import { getDb, transaction } from '../db';
import { DomainError } from '../errors';
import { newId, nowIso } from '../ids';
import { getAll as getSettings } from './settings';

interface ReadingRow {
  id: string;
  room_id: string;
  lease_id: string | null;
  kind: MeterKind;
  period: string;
  reading_x100: number;
  previous_x100: number;
  consumption_x100: number;
  rate_minor: number;
  amount_minor: number;
  charge_id: string | null;
  is_baseline: number;
  created_at: string;
  updated_at: string;
}

const toReading = (r: ReadingRow): MeterReading => ({
  id: r.id,
  roomId: r.room_id,
  leaseId: r.lease_id,
  kind: r.kind,
  period: r.period,
  readingX100: r.reading_x100,
  previousX100: r.previous_x100,
  consumptionX100: r.consumption_x100,
  rateMinor: r.rate_minor,
  amountMinor: r.amount_minor,
  chargeId: r.charge_id,
  isBaseline: r.is_baseline === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export async function listForRoom(roomId: string): Promise<MeterReading[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ReadingRow>(
    'SELECT * FROM meter_readings WHERE room_id = ? AND deleted = 0 ORDER BY period DESC, kind ASC',
    [roomId],
  );
  return rows.map(toReading);
}

export async function latest(roomId: string, kind: MeterKind): Promise<MeterReading | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ReadingRow>(
    'SELECT * FROM meter_readings WHERE room_id = ? AND kind = ? AND deleted = 0 ORDER BY period DESC LIMIT 1',
    [roomId, kind],
  );
  return row ? toReading(row) : null;
}

export interface ReadingInput {
  roomId: string;
  period: string;
  /** Meter values in hundredths. null = skip that meter. */
  waterX100: number | null;
  powerX100: number | null;
}

export interface RecordResult {
  baselines: MeterKind[];
  billed: { kind: MeterKind; amountMinor: number }[];
  hasTenant: boolean;
}

/**
 * Records monthly meter readings and bills the room's current tenant from the configured rates.
 * The very first reading of a meter is stored as a baseline (nothing is billed) because there is
 * no earlier value to measure consumption against.
 */
export async function record(input: ReadingInput): Promise<RecordResult> {
  if (input.waterX100 === null && input.powerX100 === null) {
    throw new DomainError('Enter at least one meter reading.');
  }
  if (input.period > currentPeriod()) throw new DomainError('You can’t record a reading for a future month.');
  const settings = await getSettings();
  const result: RecordResult = { baselines: [], billed: [], hasTenant: false };

  await transaction(async (tx) => {
    const room = await tx.getFirstAsync<{ id: string }>('SELECT id FROM rooms WHERE id = ? AND deleted = 0', [
      input.roomId,
    ]);
    if (!room) throw new DomainError('That room no longer exists.');
    const lease = await tx.getFirstAsync<{ id: string }>(
      `SELECT id FROM leases WHERE room_id = ? AND status = 'active' AND deleted = 0`,
      [input.roomId],
    );
    result.hasTenant = !!lease;
    const now = nowIso();

    for (const kind of ['water', 'power'] as const) {
      const cur = kind === 'water' ? input.waterX100 : input.powerX100;
      if (cur === null) continue;
      const { label, unit } = UTILITY[kind];
      const last = await tx.getFirstAsync<{ period: string; reading_x100: number }>(
        `SELECT period, reading_x100 FROM meter_readings
         WHERE room_id = ? AND kind = ? AND deleted = 0 ORDER BY period DESC LIMIT 1`,
        [input.roomId, kind],
      );
      if (last && last.period >= input.period) {
        throw new DomainError(
          `A ${label.toLowerCase()} reading for ${formatPeriod(last.period)} already exists. Delete it first to correct it.`,
        );
      }
      if (last && cur < last.reading_x100) {
        throw new DomainError(
          `The ${label.toLowerCase()} reading can’t be lower than the last one (${formatDecimal(last.reading_x100)} ${unit}).`,
        );
      }
      const baseline = !last;
      const previous = last ? last.reading_x100 : cur;
      const consumption = cur - previous;
      const rate = kind === 'water' ? settings.waterRateMinor : settings.powerRateMinor;
      const amount = baseline ? 0 : utilityAmount(consumption, rate);
      const readingId = newId();
      let chargeId: string | null = null;

      if (!baseline && lease && amount > 0) {
        chargeId = newId();
        await tx.runAsync(
          `INSERT INTO charges (id, lease_id, type, period, description, amount_minor, due_date, reading_id, created_at, updated_at, deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [
            chargeId,
            lease.id,
            kind,
            input.period,
            `${label}, ${formatPeriod(input.period)} (${formatDecimal(consumption)} ${unit})`,
            amount,
            addDays(today(), UTILITY_DUE_DAYS),
            readingId,
            now,
            now,
          ],
        );
        result.billed.push({ kind, amountMinor: amount });
      }
      if (baseline) result.baselines.push(kind);

      await tx.runAsync(
        `INSERT INTO meter_readings
           (id, room_id, lease_id, kind, period, reading_x100, previous_x100, consumption_x100, rate_minor, amount_minor, charge_id, is_baseline, created_at, updated_at, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [readingId, input.roomId, lease?.id ?? null, kind, input.period, cur, previous, consumption, rate, amount, chargeId, baseline ? 1 : 0, now, now],
      );
    }
  });
  return result;
}

/** Only the newest reading of a meter can be removed, so "previous reading" always stays consistent. */
export async function remove(readingId: string): Promise<void> {
  await transaction(async (tx) => {
    const r = await tx.getFirstAsync<ReadingRow>('SELECT * FROM meter_readings WHERE id = ? AND deleted = 0', [
      readingId,
    ]);
    if (!r) return;
    const newer = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM meter_readings WHERE room_id = ? AND kind = ? AND deleted = 0 AND period > ?',
      [r.room_id, r.kind, r.period],
    );
    if (newer) throw new DomainError('Only the most recent reading of each meter can be deleted.');
    const now = nowIso();
    await tx.runAsync('UPDATE meter_readings SET deleted = 1, updated_at = ? WHERE id = ?', [now, readingId]);
    if (r.charge_id) {
      await tx.runAsync('UPDATE charges SET deleted = 1, updated_at = ? WHERE id = ?', [now, r.charge_id]);
    }
  });
}
