import { AppSettings } from '../../types';
import { currencyByCode } from '../../domain/money';
import { getDb } from '../db';
import { DomainError } from '../errors';
import { nowIso } from '../ids';

export type SettingKey =
  | 'currency_code'
  | 'water_rate_minor'
  | 'power_rate_minor'
  | 'default_due_day'
  | 'default_room_rate_minor'
  | 'mother_water_prev_x100'
  | 'mother_water_curr_x100'
  | 'mother_water_bill_minor'
  | 'mother_power_prev_x100'
  | 'mother_power_curr_x100'
  | 'mother_power_bill_minor';

const int = (v: string | undefined, fallback: number) => {
  const n = parseInt(v ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};

export async function getAll(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM settings WHERE deleted = 0',
  );
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const currency = currencyByCode(m.currency_code ?? 'PHP');
  return {
    currencyCode: currency.code,
    currencySymbol: currency.symbol,
    waterRateMinor: int(m.water_rate_minor, 0),
    powerRateMinor: int(m.power_rate_minor, 0),
    defaultDueDay: int(m.default_due_day, 5),
    defaultRoomRateMinor: int(m.default_room_rate_minor, 0),
    motherWaterPrevX100: int(m.mother_water_prev_x100, 0),
    motherWaterCurrX100: int(m.mother_water_curr_x100, 0),
    motherWaterBillMinor: int(m.mother_water_bill_minor, 0),
    motherPowerPrevX100: int(m.mother_power_prev_x100, 0),
    motherPowerCurrX100: int(m.mother_power_curr_x100, 0),
    motherPowerBillMinor: int(m.mother_power_bill_minor, 0),
  };
}

const NON_NEGATIVE_KEYS: SettingKey[] = [
  'water_rate_minor',
  'power_rate_minor',
  'default_room_rate_minor',
  'mother_water_prev_x100',
  'mother_water_curr_x100',
  'mother_water_bill_minor',
  'mother_power_prev_x100',
  'mother_power_curr_x100',
  'mother_power_bill_minor',
];

export async function update(values: Partial<Record<SettingKey, string | number>>): Promise<void> {
  const dueDay = values.default_due_day;
  if (dueDay !== undefined && (Number(dueDay) < 1 || Number(dueDay) > 28)) {
    throw new DomainError('Due day must be between 1 and 28.');
  }
  for (const k of NON_NEGATIVE_KEYS) {
    const v = values[k];
    if (v !== undefined && (!Number.isInteger(Number(v)) || Number(v) < 0)) {
      throw new DomainError('Rates and meter readings cannot be negative.');
    }
  }
  const db = await getDb();
  const now = nowIso();
  await db.withTransactionAsync(async () => {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) continue;
      await db.runAsync(
        `INSERT INTO settings (id, key, value, created_at, updated_at, deleted)
         VALUES (?, ?, ?, ?, ?, 0)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, deleted = 0`,
        [`setting_${key}`, key, String(value), now, now],
      );
    }
  });
}

