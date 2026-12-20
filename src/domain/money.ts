// Money is stored as integer minor units (centavos/cents). Floats are never used for amounts.

export interface Currency {
  code: string;
  symbol: string;
  name: string;
}

// Only 2-decimal currencies are offered so minor-unit math stays uniform.
export const CURRENCIES: Currency[] = [
  { code: 'PHP', symbol: '₱', name: 'Philippine peso' },
  { code: 'USD', symbol: '$', name: 'US dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British pound' },
  { code: 'AUD', symbol: 'A$', name: 'Australian dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian dollar' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore dollar' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian ringgit' },
  { code: 'THB', symbol: '฿', name: 'Thai baht' },
  { code: 'INR', symbol: '₹', name: 'Indian rupee' },
];

export function currencyByCode(code: string): Currency {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

function groupThousands(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatMoney(minor: number, symbol: string): string {
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minor));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${symbol}${groupThousands(whole)}.${frac}`;
}

/** Strict parse of user input such as "1,250.50" into hundredths. Returns null if invalid. */
export function parseFixed2(input: string): number | null {
  const s = input.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  if (whole.length > 10) return null;
  return parseInt(whole, 10) * 100 + parseInt(frac.padEnd(2, '0') || '0', 10);
}

/** Hundredths → editable text like "1250.50". */
export function toInputText(x100: number): string {
  const abs = Math.abs(Math.round(x100));
  return `${x100 < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Hundredths → compact number text for meter values: 1250 → "12.5", 1200 → "12". */
export function formatDecimal(x100: number): string {
  const abs = Math.abs(Math.round(x100));
  const whole = groupThousands(Math.floor(abs / 100));
  const frac = String(abs % 100).padStart(2, '0').replace(/0+$/, '');
  return `${x100 < 0 ? '-' : ''}${whole}${frac ? '.' + frac : ''}`;
}

/**
 * Utility bill in minor units. consumption is in hundredths of a unit, rate is minor units per unit.
 * Both are integers, so the only rounding is a single, final one.
 */
export function utilityAmount(consumptionX100: number, rateMinor: number): number {
  return Math.round((consumptionX100 * rateMinor) / 100);
}
