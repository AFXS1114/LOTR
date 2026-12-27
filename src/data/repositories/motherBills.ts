import { MeterKind, MotherBill } from '../../types';
import { getDb, transaction } from '../db';
import { DomainError } from '../errors';
import { newId, nowIso } from '../ids';
import { update as updateSettings } from './settings';

interface MotherBillRow {
  id: string;
  kind: MeterKind;
  period: string;
  consumed_x100: number;
  rate_minor: number;
  created_at: string;
  updated_at: string;
}

const toMotherBill = (r: MotherBillRow): MotherBill => ({
  id: r.id,
  kind: r.kind,
  period: r.period,
  consumedX100: r.consumed_x100,
  rateMinor: r.rate_minor,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export async function list(kind?: MeterKind): Promise<MotherBill[]> {
  const db = await getDb();
  const rows = kind
    ? await db.getAllAsync<MotherBillRow>(
        'SELECT * FROM mother_bills WHERE kind = ? AND deleted = 0 ORDER BY period DESC',
        [kind],
      )
    : await db.getAllAsync<MotherBillRow>(
        'SELECT * FROM mother_bills WHERE deleted = 0 ORDER BY period DESC, kind ASC',
      );
  return rows.map(toMotherBill);
}

export async function latest(kind: MeterKind): Promise<MotherBill | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<MotherBillRow>(
    'SELECT * FROM mother_bills WHERE kind = ? AND deleted = 0 ORDER BY period DESC LIMIT 1',
    [kind],
  );
  return row ? toMotherBill(row) : null;
}

export interface MotherBillInput {
  kind: MeterKind;
  period: string;
  consumedX100: number;
  rateMinor: number;
}

export async function upsert(input: MotherBillInput): Promise<void> {
  if (!/^\d{4}-\d{2}$/.test(input.period)) {
    throw new DomainError('Select a valid month and year.');
  }
  if (!Number.isInteger(input.consumedX100) || input.consumedX100 <= 0) {
    throw new DomainError('Consumed amount must be more than zero.');
  }
  if (!Number.isInteger(input.rateMinor) || input.rateMinor <= 0) {
    throw new DomainError('Rate must be more than zero.');
  }

  const now = nowIso();
  await transaction(async (tx) => {
    const existing = await tx.getFirstAsync<{ id: string }>(
      'SELECT id FROM mother_bills WHERE kind = ? AND period = ? AND deleted = 0',
      [input.kind, input.period],
    );
    if (existing) {
      await tx.runAsync(
        'UPDATE mother_bills SET consumed_x100 = ?, rate_minor = ?, updated_at = ? WHERE id = ?',
        [input.consumedX100, input.rateMinor, now, existing.id],
      );
    } else {
      await tx.runAsync(
        `INSERT INTO mother_bills (id, kind, period, consumed_x100, rate_minor, created_at, updated_at, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
        [newId(), input.kind, input.period, input.consumedX100, input.rateMinor, now, now],
      );
    }
  });

  // Sync the latest mother bill rate to the active utility rate setting.
  const newest = await latest(input.kind);
  if (newest) {
    const key = input.kind === 'water' ? 'water_rate_minor' : 'power_rate_minor';
    await updateSettings({ [key]: newest.rateMinor });
  }
}

export async function remove(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE mother_bills SET deleted = 1, updated_at = ? WHERE id = ?', [nowIso(), id]);
}
