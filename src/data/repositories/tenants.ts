import { Tenant } from '../../types';
import { getDb, transaction } from '../db';
import { DomainError } from '../errors';
import { newId, nowIso } from '../ids';

interface TenantRow {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  emergency_contact: string;
  notes: string;
  photo_uri: string | null;
  created_at: string;
  updated_at: string;
}

export const toTenant = (r: TenantRow): Tenant => ({
  id: r.id,
  fullName: r.full_name,
  phone: r.phone,
  email: r.email,
  emergencyContact: r.emergency_contact,
  notes: r.notes,
  photoUri: r.photo_uri ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export interface TenantInput {
  fullName: string;
  phone: string;
  email: string;
  emergencyContact: string;
  notes: string;
  photoUri?: string | null;
}

function validate(input: TenantInput): TenantInput {
  const fullName = input.fullName.trim();
  if (!fullName) throw new DomainError('Tenant name is required.');
  return {
    fullName,
    phone: input.phone.trim(),
    email: input.email.trim(),
    emergencyContact: input.emergencyContact.trim(),
    notes: input.notes.trim(),
    photoUri: input.photoUri?.trim() || null,
  };
}

export async function list(): Promise<Tenant[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TenantRow>('SELECT * FROM tenants WHERE deleted = 0');
  return rows
    .map(toTenant)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' }));
}

export async function get(id: string): Promise<Tenant | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<TenantRow>('SELECT * FROM tenants WHERE id = ? AND deleted = 0', [id]);
  return row ? toTenant(row) : null;
}

export async function create(input: TenantInput): Promise<Tenant> {
  const v = validate(input);
  const id = newId();
  const now = nowIso();
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO tenants (id, full_name, phone, email, emergency_contact, notes, photo_uri, created_at, updated_at, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [id, v.fullName, v.phone, v.email, v.emergencyContact, v.notes, v.photoUri ?? null, now, now],
  );
  return (await get(id))!;
}

export async function update(id: string, input: TenantInput): Promise<void> {
  const v = validate(input);
  const db = await getDb();
  await db.runAsync(
    `UPDATE tenants SET full_name = ?, phone = ?, email = ?, emergency_contact = ?, notes = ?, photo_uri = ?, updated_at = ?
     WHERE id = ? AND deleted = 0`,
    [v.fullName, v.phone, v.email, v.emergencyContact, v.notes, v.photoUri ?? null, nowIso(), id],
  );
}

export async function remove(id: string): Promise<void> {
  await transaction(async (tx) => {
    const active = await tx.getFirstAsync<{ id: string }>(
      `SELECT id FROM leases WHERE tenant_id = ? AND status = 'active' AND deleted = 0`,
      [id],
    );
    if (active) throw new DomainError('This tenant still has a room. Move them out before deleting.');
    await tx.runAsync('UPDATE tenants SET deleted = 1, updated_at = ? WHERE id = ?', [nowIso(), id]);
  });
}
