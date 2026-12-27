import { MeterKind } from '../types';

export const UTILITY: Record<MeterKind, { label: string; unit: string }> = {
  water: { label: 'Water', unit: 'm³' },
  power: { label: 'Power', unit: 'kWh' },
};

/** Utility bills fall due this many days after the reading is recorded. */
export const UTILITY_DUE_DAYS = 7;

/** Computes rate per unit (in minor units) from mother bill amount and meter readings (in hundredths). */
export function computeMotherRate(billMinor: number, prevX100: number, currX100: number): number | null {
  const consumption = currX100 - prevX100;
  if (consumption <= 0 || billMinor < 0) return null;
  return Math.round((billMinor * 100) / consumption);
}
