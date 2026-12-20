import { MeterKind } from '../types';

export const UTILITY: Record<MeterKind, { label: string; unit: string }> = {
  water: { label: 'Water', unit: 'm³' },
  power: { label: 'Power', unit: 'kWh' },
};

/** Utility bills fall due this many days after the reading is recorded. */
export const UTILITY_DUE_DAYS = 7;
