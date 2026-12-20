import { LeaseView, Room, Tenant } from '../../types';
import { currentPeriod } from '../../domain/dates';
import { getDb } from '../db';
import { computeDues, DueRow, sumPaymentsInMonth } from './ledger';
import { listActive } from './leases';
import * as rooms from './rooms';
import * as tenants from './tenants';

/** Read models that combine several tables for list screens and the dashboard. */

export interface RoomWithStatus {
  room: Room;
  lease: LeaseView | null;
  overdueMinor: number;
}

export async function roomsWithStatus(): Promise<RoomWithStatus[]> {
  const [allRooms, active, dues] = await Promise.all([rooms.list(), listActive(), listDuesSafe()]);
  const leaseByRoom = new Map(active.map((l) => [l.roomId, l]));
  const overdueByLease = new Map(dues.map((d) => [d.lease.id, d.overdueMinor]));
  return allRooms.map((room) => {
    const lease = leaseByRoom.get(room.id) ?? null;
    return { room, lease, overdueMinor: lease ? overdueByLease.get(lease.id) ?? 0 : 0 };
  });
}

export interface TenantWithStatus {
  tenant: Tenant;
  activeLeases: LeaseView[];
  balanceMinor: number;
  overdueMinor: number;
}

export async function tenantsWithStatus(): Promise<TenantWithStatus[]> {
  const [all, dues] = await Promise.all([tenants.list(), listDuesSafe()]);
  return all.map((tenant) => {
    const mine = dues.filter((d) => d.lease.tenantId === tenant.id);
    return {
      tenant,
      activeLeases: mine.filter((d) => d.lease.status === 'active').map((d) => d.lease),
      // Credit on one lease never offsets what is owed on another.
      balanceMinor: mine.reduce((s, d) => s + Math.max(0, d.balanceMinor), 0),
      overdueMinor: mine.reduce((s, d) => s + d.overdueMinor, 0),
    };
  });
}

export interface DashboardSummary {
  totalRooms: number;
  occupied: number;
  available: number;
  outstandingMinor: number;
  overdueMinor: number;
  overdueCount: number;
  collectedThisMonthMinor: number;
  rooms: RoomWithStatus[];
  topOverdue: DueRow[];
}

export async function dashboardSummary(): Promise<DashboardSummary> {
  const [roomList, dues, collected] = await Promise.all([
    roomsWithStatus(),
    listDuesSafe(),
    sumPaymentsInMonth(currentPeriod()),
  ]);
  const overdue = dues.filter((d) => d.overdueMinor > 0);
  const occupied = roomList.filter((r) => r.lease).length;
  return {
    totalRooms: roomList.length,
    occupied,
    available: roomList.length - occupied,
    outstandingMinor: dues.reduce((s, d) => s + Math.max(0, d.balanceMinor), 0),
    overdueMinor: overdue.reduce((s, d) => s + d.overdueMinor, 0),
    overdueCount: overdue.length,
    collectedThisMonthMinor: collected,
    rooms: roomList,
    topOverdue: overdue.slice(0, 5),
  };
}

async function listDuesSafe(): Promise<DueRow[]> {
  return computeDues(await getDb());
}
