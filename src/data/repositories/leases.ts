import { Lease, LeaseView } from '../../types';
import {
  currentPeriod,
  dueDateFor,
  formatPeriod,
  isValidISODate,
  periodOf,
  periodsBetween,
  today,
} from '../../domain/dates';
import { Exec, getDb, transaction } from '../db';
import { DomainError } from '../errors';
import { newId, nowIso } from '../ids';

export interface LeaseRow {
  id: string;
  tenant_id: string;
  room_id: string;
  start_date: string;
  end_date: string | null;
  monthly_rent_minor: number;
  deposit_minor: number;
  due_day: number;
  status: 'active' | 'ended';
  created_at: string;
  updated_at: string;
  tenant_name?: string;
  room_name?: string;
}

export const toLease = (r: LeaseRow): Lease => ({
  id: r.id,
  tenantId: r.tenant_id,
  roomId: r.room_id,
  startDate: r.start_date,
  endDate: r.end_date,
  monthlyRentMinor: r.monthly_rent_minor,
  depositMinor: r.deposit_minor,
  dueDay: r.due_day,
  status: r.status,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const toLeaseView = (r: LeaseRow): LeaseView => ({
  ...toLease(r),
  tenantName: r.tenant_name ?? 'Unknown tenant',
  roomName: r.room_name ?? 'Unknown room',
});

// Joins ignore the tenant/room soft-delete flag on purpose: history must keep showing names.
export const LEASE_VIEW_SQL = `
  SELECT l.*, t.full_name AS tenant_name, r.name AS room_name
  FROM leases l
  JOIN tenants t ON t.id = l.tenant_id
  JOIN rooms r ON r.id = l.room_id`;

/**
 * Creates any missing monthly rent charges for a lease, from its start month through
 * min(uptoPeriod, end month). Safe to call repeatedly (idempotent via deterministic ids).
 */
export async function generateRentCharges(
  x: Exec,
  lease: Lease,
  uptoPeriod: string,
  now: string,
): Promise<void> {
  const first = periodOf(lease.startDate);
  const endPeriod = lease.endDate ? periodOf(lease.endDate) : uptoPeriod;
  const last = endPeriod < uptoPeriod ? endPeriod : uptoPeriod;
  for (const p of periodsBetween(first, last)) {
    let due = dueDateFor(p, lease.dueDay);
    if (p === first && due < lease.startDate) due = lease.startDate; // first month is due on move-in
    await x.runAsync(
      `INSERT OR IGNORE INTO charges
         (id, lease_id, type, period, description, amount_minor, due_date, reading_id, created_at, updated_at, deleted)
       VALUES (?, ?, 'rent', ?, ?, ?, ?, NULL, ?, ?, 0)`,
      [`rent_${lease.id}_${p}`, lease.id, p, `Rent for ${formatPeriod(p)}`, lease.monthlyRentMinor, due, now, now],
    );
  }
}

export async function get(id: string): Promise<LeaseView | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<LeaseRow>(`${LEASE_VIEW_SQL} WHERE l.id = ? AND l.deleted = 0`, [id]);
  return row ? toLeaseView(row) : null;
}

export async function listForTenant(tenantId: string): Promise<LeaseView[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LeaseRow>(
    `${LEASE_VIEW_SQL} WHERE l.tenant_id = ? AND l.deleted = 0 ORDER BY l.start_date DESC`,
    [tenantId],
  );
  return rows.map(toLeaseView);
}

export async function listForRoom(roomId: string): Promise<LeaseView[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LeaseRow>(
    `${LEASE_VIEW_SQL} WHERE l.room_id = ? AND l.deleted = 0 ORDER BY l.start_date DESC`,
    [roomId],
  );
  return rows.map(toLeaseView);
}

export async function listActive(): Promise<LeaseView[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<LeaseRow>(
    `${LEASE_VIEW_SQL} WHERE l.status = 'active' AND l.deleted = 0`,
  );
  return rows.map(toLeaseView);
}

export interface MoveInInput {
  tenantId: string;
  roomId: string;
  startDate: string;
  monthlyRentMinor: number;
  depositMinor: number;
  dueDay: number;
}

export async function moveIn(input: MoveInInput): Promise<LeaseView> {
  if (!isValidISODate(input.startDate)) throw new DomainError('Enter a valid move-in date.');
  if (input.startDate > today()) throw new DomainError('Move-in date cannot be in the future.');
  if (!Number.isInteger(input.monthlyRentMinor) || input.monthlyRentMinor <= 0) {
    throw new DomainError('Monthly rent must be more than zero.');
  }
  if (!Number.isInteger(input.depositMinor) || input.depositMinor < 0) {
    throw new DomainError('Deposit cannot be negative.');
  }
  if (!Number.isInteger(input.dueDay) || input.dueDay < 1 || input.dueDay > 28) {
    throw new DomainError('Due day must be between 1 and 28.');
  }
  const id = newId();
  const now = nowIso();
  await transaction(async (tx) => {
    const tenant = await tx.getFirstAsync<{ id: string }>('SELECT id FROM tenants WHERE id = ? AND deleted = 0', [
      input.tenantId,
    ]);
    if (!tenant) throw new DomainError('That tenant no longer exists.');
    const room = await tx.getFirstAsync<{ id: string; name: string }>(
      'SELECT id, name FROM rooms WHERE id = ? AND deleted = 0',
      [input.roomId],
    );
    if (!room) throw new DomainError('That room no longer exists.');
    const occupied = await tx.getFirstAsync<{ id: string }>(
      `SELECT id FROM leases WHERE room_id = ? AND status = 'active' AND deleted = 0`,
      [input.roomId],
    );
    if (occupied) throw new DomainError(`Room ${room.name} is already occupied.`);

    await tx.runAsync(
      `INSERT INTO leases
         (id, tenant_id, room_id, start_date, end_date, monthly_rent_minor, deposit_minor, due_day, status, created_at, updated_at, deleted)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, 'active', ?, ?, 0)`,
      [id, input.tenantId, input.roomId, input.startDate, input.monthlyRentMinor, input.depositMinor, input.dueDay, now, now],
    );
    const row = await tx.getFirstAsync<LeaseRow>('SELECT * FROM leases WHERE id = ?', [id]);
    await generateRentCharges(tx, toLease(row!), currentPeriod(), now);
  });
  return (await get(id))!;
}

export async function moveOut(leaseId: string, endDate: string): Promise<void> {
  if (!isValidISODate(endDate)) throw new DomainError('Enter a valid move-out date.');
  if (endDate > today()) throw new DomainError('Move-out date cannot be in the future.');
  await transaction(async (tx) => {
    const row = await tx.getFirstAsync<LeaseRow>(
      `SELECT * FROM leases WHERE id = ? AND status = 'active' AND deleted = 0`,
      [leaseId],
    );
    if (!row) throw new DomainError('This tenant has already moved out.');
    if (endDate < row.start_date) throw new DomainError('Move-out date cannot be before the move-in date.');
    const now = nowIso();
    await tx.runAsync(`UPDATE leases SET status = 'ended', end_date = ?, updated_at = ? WHERE id = ?`, [
      endDate,
      now,
      leaseId,
    ]);
    // Drop rent for months after the move-out month (only possible when back-dating the move-out).
    await tx.runAsync(
      `UPDATE charges SET deleted = 1, updated_at = ?
       WHERE lease_id = ? AND type = 'rent' AND period > ? AND deleted = 0`,
      [now, leaseId, periodOf(endDate)],
    );
    const updated = await tx.getFirstAsync<LeaseRow>('SELECT * FROM leases WHERE id = ?', [leaseId]);
    await generateRentCharges(tx, toLease(updated!), currentPeriod(), now);
  });
}
