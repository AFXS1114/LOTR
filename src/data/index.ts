// The ONLY entry point the UI uses to touch data. Screens never write SQL.
// To add sync later, wrap or extend these repositories; no screen needs to change.
import * as settings from './repositories/settings';
import * as rooms from './repositories/rooms';
import * as tenants from './repositories/tenants';
import * as leases from './repositories/leases';
import * as ledger from './repositories/ledger';
import * as readings from './repositories/readings';
import * as overview from './repositories/overview';
import * as motherBills from './repositories/motherBills';

export { initDatabase } from './db';
export { errorMessage, DomainError } from './errors';
export const repo = { settings, rooms, tenants, leases, ledger, readings, overview, motherBills };
export type { RoomWithStatus, TenantWithStatus, DashboardSummary } from './repositories/overview';
export type { DueRow, LeaseLedger } from './repositories/ledger';
export type { RecordResult } from './repositories/readings';
