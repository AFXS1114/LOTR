import { Charge, LeaseView, Payment, PaymentMethod } from '../../types';
import { buildLedger, Ledger } from '../../domain/billing';
import { currentPeriod, isValidISODate, today } from '../../domain/dates';
import { Exec, getDb, transaction } from '../db';
import { DomainError } from '../errors';
import { newId, nowIso } from '../ids';
import { generateRentCharges, LEASE_VIEW_SQL, LeaseRow, toLease, toLeaseView } from './leases';

interface ChargeRow {
  id: string;
  lease_id: string;
  type: Charge['type'];
  period: string;
  description: string;
  amount_minor: number;
  due_date: string;
  reading_id: string | null;
  created_at: string;
  updated_at: string;
}

interface PaymentRow {
  id: string;
  lease_id: string;
  amount_minor: number;
  paid_at: string;
  method: PaymentMethod;
  note: string;
  created_at: string;
  updated_at: string;
}

const toCharge = (r: ChargeRow): Charge => ({
  id: r.id,
  leaseId: r.lease_id,
  type: r.type,
  period: r.period,
  description: r.description,
  amountMinor: r.amount_minor,
  dueDate: r.due_date,
  readingId: r.reading_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toPayment = (r: PaymentRow): Payment => ({
  id: r.id,
  leaseId: r.lease_id,
  amountMinor: r.amount_minor,
  paidAt: r.paid_at,
  method: r.method,
  note: r.note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** Creates rent charges for every active lease up to the current month. Call at launch and on resume. */
export async function ensureRentCharges(): Promise<void> {
  const period = currentPeriod();
  await transaction(async (tx) => {
    const rows = await tx.getAllAsync<LeaseRow>(`SELECT * FROM leases WHERE status = 'active' AND deleted = 0`);
    const now = nowIso();
    for (const r of rows) await generateRentCharges(tx, toLease(r), period, now);
  });
}

export interface LeaseLedger {
  lease: LeaseView;
  ledger: Ledger;
  payments: Payment[];
}

export async function getLedger(leaseId: string): Promise<LeaseLedger | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<LeaseRow>(`${LEASE_VIEW_SQL} WHERE l.id = ? AND l.deleted = 0`, [leaseId]);
  if (!row) return null;
  const charges = (
    await db.getAllAsync<ChargeRow>('SELECT * FROM charges WHERE lease_id = ? AND deleted = 0', [leaseId])
  ).map(toCharge);
  const payments = (
    await db.getAllAsync<PaymentRow>(
      'SELECT * FROM payments WHERE lease_id = ? AND deleted = 0 ORDER BY paid_at DESC, created_at DESC',
      [leaseId],
    )
  ).map(toPayment);
  return { lease: toLeaseView(row), ledger: buildLedger(charges, payments, today()), payments };
}

export interface DueRow {
  lease: LeaseView;
  balanceMinor: number;
  overdueMinor: number;
  oldestOverdueDate: string | null;
  creditMinor: number;
}

/** One row per lease that is active or still has a non-zero balance. */
export async function listDues(): Promise<DueRow[]> {
  const db = await getDb();
  return computeDues(db);
}

export async function computeDues(x: Exec): Promise<DueRow[]> {
  const [leaseRows, chargeRows, paymentRows] = await Promise.all([
    x.getAllAsync<LeaseRow>(`${LEASE_VIEW_SQL} WHERE l.deleted = 0`),
    x.getAllAsync<ChargeRow>('SELECT * FROM charges WHERE deleted = 0'),
    x.getAllAsync<PaymentRow>('SELECT * FROM payments WHERE deleted = 0'),
  ]);
  const chargesBy = new Map<string, Charge[]>();
  for (const c of chargeRows.map(toCharge)) {
    const arr = chargesBy.get(c.leaseId) ?? [];
    arr.push(c);
    chargesBy.set(c.leaseId, arr);
  }
  const paymentsBy = new Map<string, Payment[]>();
  for (const p of paymentRows.map(toPayment)) {
    const arr = paymentsBy.get(p.leaseId) ?? [];
    arr.push(p);
    paymentsBy.set(p.leaseId, arr);
  }
  const t = today();
  const out: DueRow[] = [];
  for (const row of leaseRows) {
    const lease = toLeaseView(row);
    const l = buildLedger(chargesBy.get(lease.id) ?? [], paymentsBy.get(lease.id) ?? [], t);
    if (lease.status === 'ended' && l.balanceMinor === 0) continue;
    out.push({
      lease,
      balanceMinor: l.balanceMinor,
      overdueMinor: l.overdueMinor,
      oldestOverdueDate: l.oldestOverdueDate,
      creditMinor: l.creditMinor,
    });
  }
  return out.sort(
    (a, b) => b.overdueMinor - a.overdueMinor || b.balanceMinor - a.balanceMinor || a.lease.tenantName.localeCompare(b.lease.tenantName),
  );
}

export interface CollectionRecord extends Payment {
  tenantName: string;
  roomName: string;
}

interface CollectionRow extends PaymentRow {
  tenant_name: string;
  room_name: string;
}

export async function listPaymentsInMonth(period: string): Promise<CollectionRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<CollectionRow>(
    `SELECT p.*, t.full_name AS tenant_name, r.name AS room_name
     FROM payments p
     JOIN leases l ON l.id = p.lease_id
     JOIN tenants t ON t.id = l.tenant_id
     JOIN rooms r ON r.id = l.room_id
     WHERE p.deleted = 0 AND l.deleted = 0 AND substr(p.paid_at, 1, 7) = ?
     ORDER BY p.paid_at DESC, p.created_at DESC`,
    [period],
  );
  return rows.map((r) => ({
    ...toPayment(r),
    tenantName: r.tenant_name,
    roomName: r.room_name,
  }));
}

export async function sumPaymentsInMonth(period: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number | null }>(
    `SELECT SUM(amount_minor) AS total FROM payments WHERE deleted = 0 AND substr(paid_at, 1, 7) = ?`,
    [period],
  );
  return row?.total ?? 0;
}

export interface PaymentInput {
  leaseId: string;
  amountMinor: number;
  paidAt: string;
  method: PaymentMethod;
  note: string;
}

export async function addPayment(input: PaymentInput): Promise<void> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new DomainError('Payment amount must be more than zero.');
  }
  if (!isValidISODate(input.paidAt)) throw new DomainError('Enter a valid payment date.');
  if (input.paidAt > today()) throw new DomainError('Payment date cannot be in the future.');
  const db = await getDb();
  const lease = await db.getFirstAsync<{ id: string }>('SELECT id FROM leases WHERE id = ? AND deleted = 0', [
    input.leaseId,
  ]);
  if (!lease) throw new DomainError('This lease no longer exists.');
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO payments (id, lease_id, amount_minor, paid_at, method, note, created_at, updated_at, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [newId(), input.leaseId, input.amountMinor, input.paidAt, input.method, input.note.trim(), now, now],
  );
}

export async function removePayment(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE payments SET deleted = 1, updated_at = ? WHERE id = ?', [nowIso(), id]);
}

export interface ChargeInput {
  leaseId: string;
  type?: Charge['type'];
  period?: string;
  description: string;
  amountMinor: number;
  dueDate: string;
}

/** Manual one-off charge (repairs, late fee, or utility charge from mother bill). */
export async function addCharge(input: ChargeInput): Promise<void> {
  const description = input.description.trim();
  if (!description) throw new DomainError('Describe what this charge is for.');
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new DomainError('Charge amount must be more than zero.');
  }
  if (!isValidISODate(input.dueDate)) throw new DomainError('Enter a valid due date.');
  const type = input.type ?? 'other';
  const period = input.period ?? input.dueDate.slice(0, 7);
  const db = await getDb();
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO charges (id, lease_id, type, period, description, amount_minor, due_date, reading_id, created_at, updated_at, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0)`,
    [newId(), input.leaseId, type, period, description, input.amountMinor, input.dueDate, now, now],
  );
}

/** Only manual charges can be removed directly. Rent is automatic; reading-linked charges go with their reading. */
export async function removeCharge(id: string): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ type: string; reading_id: string | null }>(
    'SELECT type, reading_id FROM charges WHERE id = ? AND deleted = 0',
    [id],
  );
  if (!row) return;
  if (row.type === 'rent' || row.reading_id) {
    throw new DomainError('Rent and meter-reading charges can’t be deleted here. Delete the meter reading instead.');
  }
  await db.runAsync('UPDATE charges SET deleted = 1, updated_at = ? WHERE id = ?', [nowIso(), id]);
}
