// All business dates are LOCAL calendar dates. Never use toISOString() for these:
// it converts to UTC and shifts the day for users ahead of UTC (e.g. Manila, UTC+8).

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const pad2 = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export const today = () => toISODate(new Date());

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toISODate(parseISODate(s)) === s;
}

export const periodOf = (date: string) => date.slice(0, 7);
export const currentPeriod = () => periodOf(today());

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split('-').map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad2((idx % 12) + 1)}`;
}

/** Inclusive list of periods; "YYYY-MM" strings compare correctly as text. */
export function periodsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let p = from;
  while (p <= to && out.length < 600) {
    out.push(p);
    p = addMonths(p, 1);
  }
  return out;
}

/** Due date within a period, clamped to the month's last day (e.g. day 31 in February). */
export function dueDateFor(period: string, dueDay: number): string {
  const [y, m] = period.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${period}-${pad2(Math.min(dueDay, last))}`;
}

export function addDays(date: string, n: number): string {
  const d = parseISODate(date);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86400000);
}

export function formatDate(s: string): string {
  const [y, m, d] = s.split('-').map(Number);
  return `${d} ${MON[m - 1]} ${y}`;
}

export function formatPeriod(p: string): string {
  const [y, m] = p.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}
