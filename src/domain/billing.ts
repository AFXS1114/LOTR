import { Charge, Payment } from '../types';

export type ChargeStatus = 'paid' | 'partial' | 'overdue' | 'due';

export interface LedgerCharge extends Charge {
  paidMinor: number;
  remainingMinor: number;
  status: ChargeStatus;
}

export interface Ledger {
  charges: LedgerCharge[];
  totalChargedMinor: number;
  totalPaidMinor: number;
  /** charged - paid. Positive = tenant owes; negative = tenant is in credit. */
  balanceMinor: number;
  overdueMinor: number;
  oldestOverdueDate: string | null;
  creditMinor: number;
}

/**
 * Payments are not tied to individual charges. They are applied oldest-due-first (FIFO)
 * whenever the ledger is computed, so deleting or adding a payment can never leave
 * the data inconsistent, and the rule is easy to reproduce on any synced device.
 */
export function buildLedger(charges: Charge[], payments: Payment[], today: string): Ledger {
  const sorted = [...charges].sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
  const totalPaid = payments.reduce((s, p) => s + p.amountMinor, 0);
  let pool = totalPaid;
  let totalCharged = 0;
  let overdue = 0;
  let oldestOverdue: string | null = null;

  const ledgerCharges = sorted.map<LedgerCharge>((c) => {
    const applied = Math.min(pool, c.amountMinor);
    pool -= applied;
    totalCharged += c.amountMinor;
    const remaining = c.amountMinor - applied;
    let status: ChargeStatus;
    if (remaining === 0) status = 'paid';
    else if (c.dueDate < today) status = 'overdue';
    else status = applied > 0 ? 'partial' : 'due';
    if (status === 'overdue') {
      overdue += remaining;
      if (!oldestOverdue) oldestOverdue = c.dueDate;
    }
    return { ...c, paidMinor: applied, remainingMinor: remaining, status };
  });

  return {
    charges: ledgerCharges,
    totalChargedMinor: totalCharged,
    totalPaidMinor: totalPaid,
    balanceMinor: totalCharged - totalPaid,
    overdueMinor: overdue,
    oldestOverdueDate: oldestOverdue,
    creditMinor: pool,
  };
}
