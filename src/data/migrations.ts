import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Versioned schema migrations, tracked with PRAGMA user_version.
 * RULES: never edit a migration once released. Add a new one with the next version number.
 *
 * Every table carries: id (UUID text), created_at, updated_at (UTC ISO text), deleted (0/1 soft delete).
 * Deleted rows are kept (tombstones) so a future sync can propagate deletions.
 */

const AUDIT = `
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0`;

const TABLES = ['settings', 'rooms', 'tenants', 'leases', 'charges', 'payments', 'meter_readings'];
// Lets a future sync query "everything changed since X" efficiently.
const UPDATED_INDEXES = TABLES.map(
  (t) => `CREATE INDEX idx_${t}_updated ON ${t}(updated_at);`,
).join('\n');

const NOW = `strftime('%Y-%m-%dT%H:%M:%fZ','now')`;
const seed = (key: string, value: string) =>
  `INSERT INTO settings (id, key, value, created_at, updated_at, deleted)
   VALUES ('setting_${key}', '${key}', '${value}', ${NOW}, ${NOW}, 0);`;

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
      CREATE TABLE settings (
        id TEXT PRIMARY KEY NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,${AUDIT}
      );
      CREATE UNIQUE INDEX idx_settings_key ON settings(key);

      CREATE TABLE rooms (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        monthly_rate_minor INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',${AUDIT}
      );
      CREATE UNIQUE INDEX idx_rooms_name ON rooms(name COLLATE NOCASE) WHERE deleted = 0;

      CREATE TABLE tenants (
        id TEXT PRIMARY KEY NOT NULL,
        full_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        emergency_contact TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',${AUDIT}
      );

      CREATE TABLE leases (
        id TEXT PRIMARY KEY NOT NULL,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        room_id TEXT NOT NULL REFERENCES rooms(id),
        start_date TEXT NOT NULL,
        end_date TEXT,
        monthly_rent_minor INTEGER NOT NULL,
        deposit_minor INTEGER NOT NULL DEFAULT 0,
        due_day INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active','ended')),${AUDIT}
      );
      -- A room can have only one active lease at a time (enforced by the database itself).
      CREATE UNIQUE INDEX idx_leases_active_room ON leases(room_id) WHERE status = 'active' AND deleted = 0;
      CREATE INDEX idx_leases_tenant ON leases(tenant_id);

      CREATE TABLE charges (
        id TEXT PRIMARY KEY NOT NULL,
        lease_id TEXT NOT NULL REFERENCES leases(id),
        type TEXT NOT NULL CHECK (type IN ('rent','water','power','other')),
        period TEXT NOT NULL,
        description TEXT NOT NULL,
        amount_minor INTEGER NOT NULL,
        due_date TEXT NOT NULL,
        reading_id TEXT,${AUDIT}
      );
      CREATE INDEX idx_charges_lease ON charges(lease_id);
      -- One rent charge per lease per month. Rent charge ids are deterministic
      -- (rent_<leaseId>_<period>) so two synced devices generating the same month converge on one row.
      CREATE UNIQUE INDEX idx_charges_rent_period ON charges(lease_id, period) WHERE type = 'rent' AND deleted = 0;

      CREATE TABLE payments (
        id TEXT PRIMARY KEY NOT NULL,
        lease_id TEXT NOT NULL REFERENCES leases(id),
        amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
        paid_at TEXT NOT NULL,
        method TEXT NOT NULL CHECK (method IN ('cash','bank','ewallet','other')),
        note TEXT NOT NULL DEFAULT '',${AUDIT}
      );
      CREATE INDEX idx_payments_lease ON payments(lease_id);

      CREATE TABLE meter_readings (
        id TEXT PRIMARY KEY NOT NULL,
        room_id TEXT NOT NULL REFERENCES rooms(id),
        lease_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('water','power')),
        period TEXT NOT NULL,
        reading_x100 INTEGER NOT NULL,
        previous_x100 INTEGER NOT NULL,
        consumption_x100 INTEGER NOT NULL,
        rate_minor INTEGER NOT NULL,
        amount_minor INTEGER NOT NULL,
        charge_id TEXT,
        is_baseline INTEGER NOT NULL DEFAULT 0,${AUDIT}
      );
      CREATE UNIQUE INDEX idx_readings_room_kind_period ON meter_readings(room_id, kind, period) WHERE deleted = 0;

      ${UPDATED_INDEXES}

      ${seed('currency_code', 'PHP')}
      ${seed('water_rate_minor', '0')}
      ${seed('power_rate_minor', '0')}
      ${seed('default_due_day', '5')}
      ${seed('default_room_rate_minor', '0')}
    `,
  },
  {
    version: 2,
    name: 'room submeters and mother readings',
    sql: `
      ALTER TABLE rooms ADD COLUMN has_water_submeter INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE rooms ADD COLUMN has_power_submeter INTEGER NOT NULL DEFAULT 1;
      ${seed('mother_water_prev_x100', '0')}
      ${seed('mother_water_curr_x100', '0')}
      ${seed('mother_water_bill_minor', '0')}
      ${seed('mother_power_prev_x100', '0')}
      ${seed('mother_power_curr_x100', '0')}
      ${seed('mother_power_bill_minor', '0')}
    `,
  },
  {
    version: 3,
    name: 'mother bills table',
    sql: `
      CREATE TABLE mother_bills (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('water','power')),
        period TEXT NOT NULL,
        consumed_x100 INTEGER NOT NULL,
        rate_minor INTEGER NOT NULL,${AUDIT}
      );
      CREATE UNIQUE INDEX idx_mother_bills_kind_period ON mother_bills(kind, period) WHERE deleted = 0;
      CREATE INDEX idx_mother_bills_updated ON mother_bills(updated_at);
    `,
  },
  {
    version: 4,
    name: 'tenant photo',
    sql: `
      ALTER TABLE tenants ADD COLUMN photo_uri TEXT;
    `,
  },
  // Future: { version: 5, name: 'sync metadata', sql: `...` } — add sync tables/columns here.
];

export async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    await db.withTransactionAsync(async () => {
      await db.execAsync(m.sql);
      await db.execAsync(`PRAGMA user_version = ${m.version};`);
    });
  }
}
