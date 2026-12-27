// Shared domain types. Money is always an integer in minor units (e.g. centavos).
// Dates are local calendar dates "YYYY-MM-DD"; periods are "YYYY-MM".
// Timestamps (createdAt/updatedAt) are UTC ISO strings so they merge cleanly during future sync.

export type LeaseStatus = 'active' | 'ended';
export type ChargeType = 'rent' | 'water' | 'power' | 'other';
export type MeterKind = 'water' | 'power';
export type PaymentMethod = 'cash' | 'bank' | 'ewallet' | 'other';

export interface Audit {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface Room extends Audit {
  name: string;
  monthlyRateMinor: number;
  notes: string;
  hasWaterSubmeter: boolean;
  hasPowerSubmeter: boolean;
}

export interface Tenant extends Audit {
  fullName: string;
  phone: string;
  email: string;
  emergencyContact: string;
  notes: string;
  photoUri: string | null;
}

export interface Lease extends Audit {
  tenantId: string;
  roomId: string;
  startDate: string;
  endDate: string | null;
  monthlyRentMinor: number;
  depositMinor: number;
  dueDay: number;
  status: LeaseStatus;
}

export interface LeaseView extends Lease {
  tenantName: string;
  roomName: string;
}

export interface Charge extends Audit {
  leaseId: string;
  type: ChargeType;
  period: string;
  description: string;
  amountMinor: number;
  dueDate: string;
  readingId: string | null;
}

export interface Payment extends Audit {
  leaseId: string;
  amountMinor: number;
  paidAt: string;
  method: PaymentMethod;
  note: string;
}

export interface MeterReading extends Audit {
  roomId: string;
  leaseId: string | null;
  kind: MeterKind;
  period: string;
  readingX100: number;
  previousX100: number;
  consumptionX100: number;
  rateMinor: number;
  amountMinor: number;
  chargeId: string | null;
  isBaseline: boolean;
}

export interface MotherBill extends Audit {
  kind: MeterKind;
  period: string;
  consumedX100: number;
  rateMinor: number;
}

export interface AppSettings {
  currencyCode: string;
  currencySymbol: string;
  waterRateMinor: number;
  powerRateMinor: number;
  defaultDueDay: number;
  defaultRoomRateMinor: number;
  motherWaterPrevX100: number;
  motherWaterCurrX100: number;
  motherWaterBillMinor: number;
  motherPowerPrevX100: number;
  motherPowerCurrX100: number;
  motherPowerBillMinor: number;
}
