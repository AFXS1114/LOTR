import { Room } from '../../types';
import { Exec, getDb, transaction } from '../db';
import { DomainError } from '../errors';
import { newId, nowIso } from '../ids';

interface RoomRow {
  id: string;
  name: string;
  monthly_rate_minor: number;
  notes: string;
  has_water_submeter: number;
  has_power_submeter: number;
  created_at: string;
  updated_at: string;
}

const toRoom = (r: RoomRow): Room => ({
  id: r.id,
  name: r.name,
  monthlyRateMinor: r.monthly_rate_minor,
  notes: r.notes,
  hasWaterSubmeter: r.has_water_submeter === 1,
  hasPowerSubmeter: r.has_power_submeter === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export interface RoomInput {
  name: string;
  monthlyRateMinor: number;
  notes: string;
  hasWaterSubmeter: boolean;
  hasPowerSubmeter: boolean;
}

function validate(input: RoomInput): RoomInput {
  const name = input.name.trim();
  if (!name) throw new DomainError('Room name is required.');
  if (!Number.isInteger(input.monthlyRateMinor) || input.monthlyRateMinor < 0) {
    throw new DomainError('Monthly rate must be zero or more.');
  }
  return {
    name,
    monthlyRateMinor: input.monthlyRateMinor,
    notes: input.notes.trim(),
    hasWaterSubmeter: input.hasWaterSubmeter,
    hasPowerSubmeter: input.hasPowerSubmeter,
  };
}

async function assertNameFree(x: Exec, name: string, exceptId?: string) {
  const dup = await x.getFirstAsync<{ id: string }>(
    'SELECT id FROM rooms WHERE deleted = 0 AND name = ? COLLATE NOCASE AND id != ?',
    [name, exceptId ?? ''],
  );
  if (dup) throw new DomainError(`A room named "${name}" already exists.`);
}

export async function list(): Promise<Room[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RoomRow>('SELECT * FROM rooms WHERE deleted = 0');
  return rows
    .map(toRoom)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
}

export async function get(id: string): Promise<Room | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RoomRow>('SELECT * FROM rooms WHERE id = ? AND deleted = 0', [id]);
  return row ? toRoom(row) : null;
}

export async function create(input: RoomInput): Promise<Room> {
  const v = validate(input);
  const id = newId();
  const now = nowIso();
  await transaction(async (tx) => {
    await assertNameFree(tx, v.name);
    await tx.runAsync(
      `INSERT INTO rooms (id, name, monthly_rate_minor, notes, has_water_submeter, has_power_submeter, created_at, updated_at, deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        id,
        v.name,
        v.monthlyRateMinor,
        v.notes,
        v.hasWaterSubmeter ? 1 : 0,
        v.hasPowerSubmeter ? 1 : 0,
        now,
        now,
      ],
    );
  });
  return (await get(id))!;
}

export async function update(id: string, input: RoomInput): Promise<void> {
  const v = validate(input);
  await transaction(async (tx) => {
    await assertNameFree(tx, v.name, id);
    await tx.runAsync(
      `UPDATE rooms SET name = ?, monthly_rate_minor = ?, notes = ?, has_water_submeter = ?, has_power_submeter = ?, updated_at = ? WHERE id = ? AND deleted = 0`,
      [v.name, v.monthlyRateMinor, v.notes, v.hasWaterSubmeter ? 1 : 0, v.hasPowerSubmeter ? 1 : 0, nowIso(), id],
    );
  });
}

/** Changes the default rent for future move-ins. Existing leases keep the rent they were signed with. */
export async function setRates(updates: { id: string; monthlyRateMinor: number }[]): Promise<void> {
  for (const u of updates) {
    if (!Number.isInteger(u.monthlyRateMinor) || u.monthlyRateMinor < 0) {
      throw new DomainError('Room rates cannot be negative.');
    }
  }
  const now = nowIso();
  await transaction(async (tx) => {
    for (const u of updates) {
      await tx.runAsync(
        'UPDATE rooms SET monthly_rate_minor = ?, updated_at = ? WHERE id = ? AND deleted = 0 AND monthly_rate_minor != ?',
        [u.monthlyRateMinor, now, u.id, u.monthlyRateMinor],
      );
    }
  });
}

export async function remove(id: string): Promise<void> {
  await transaction(async (tx) => {
    const active = await tx.getFirstAsync<{ id: string }>(
      `SELECT id FROM leases WHERE room_id = ? AND status = 'active' AND deleted = 0`,
      [id],
    );
    if (active) throw new DomainError('This room is occupied. Move the tenant out before deleting it.');
    await tx.runAsync('UPDATE rooms SET deleted = 1, updated_at = ? WHERE id = ?', [nowIso(), id]);
  });
}
