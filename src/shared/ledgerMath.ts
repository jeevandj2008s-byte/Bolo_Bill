import { diffDaysISO, getTodayIST } from './dateResolver';
import type { Customer, Entry, LedgerCustomer } from './types';

export interface CustomerMathResult {
  balance: number;
  overdueAmount: number;
  isOverdue: boolean;
  daysLate: number;
  nearestDueDate: string | null;
  lastActivityAt: string | null;
}

/**
 * Computes confirmed non-voided balance and FIFO-allocated overdue totals.
 * Balance = sum(udhaar) - sum(payment) over confirmed=1, voided=0 entries.
 * Overdue: udhaar with due_date < todayIST and remaining FIFO balance > 0 while customer balance > 0.
 */
export function computeCustomerBalanceFIFO(
  entries: Entry[],
  todayISO: string = getTodayIST()
): CustomerMathResult {
  const valid = entries
    .filter((e) => e.confirmed === 1 && e.voided === 0)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);

  let totalUdhaar = 0;
  let totalPayment = 0;
  const udhaars: Array<{ amount: number; remaining: number; due_date: string | null }> = [];

  for (const entry of valid) {
    if (entry.type === 'udhaar') {
      totalUdhaar += entry.amount;
      udhaars.push({ amount: entry.amount, remaining: entry.amount, due_date: entry.due_date });
    } else {
      totalPayment += entry.amount;
    }
  }

  const balance = totalUdhaar - totalPayment;
  let paymentPool = totalPayment;

  // Apply payments oldest-first (FIFO)
  for (const u of udhaars) {
    if (paymentPool <= 0) break;
    const applied = Math.min(u.remaining, paymentPool);
    u.remaining -= applied;
    paymentPool -= applied;
  }

  let overdueAmount = 0;
  let maxDaysLate = 0;
  let nearestDueDate: string | null = null;

  if (balance > 0) {
    for (const u of udhaars) {
      if (u.remaining <= 0) continue;
      if (u.due_date) {
        if (!nearestDueDate || u.due_date < nearestDueDate) {
          nearestDueDate = u.due_date;
        }
        if (u.due_date < todayISO) {
          overdueAmount += u.remaining;
          const late = diffDaysISO(u.due_date, todayISO);
          if (late > maxDaysLate) maxDaysLate = late;
        }
      }
    }
  }

  const lastActivityAt = valid.length > 0 ? valid[valid.length - 1].created_at : null;

  return {
    balance,
    overdueAmount,
    isOverdue: overdueAmount > 0 && balance > 0,
    daysLate: maxDaysLate,
    nearestDueDate,
    lastActivityAt,
  };
}

export function buildLedger(
  customers: Customer[],
  entries: Entry[],
  todayISO: string = getTodayIST()
): LedgerCustomer[] {
  const byCustomer = new Map<number, Entry[]>();
  for (const e of entries) {
    const arr = byCustomer.get(e.customer_id) ?? [];
    arr.push(e);
    byCustomer.set(e.customer_id, arr);
  }

  return customers
    .map((c) => {
      const stats = computeCustomerBalanceFIFO(byCustomer.get(c.id) ?? [], todayISO);
      return {
        id: c.id,
        name: c.name,
        aliases: c.aliases,
        language: c.language,
        phone: c.phone,
        balance: stats.balance,
        overdue_amount: stats.overdueAmount,
        is_overdue: stats.isOverdue,
        days_late: stats.daysLate,
        nearest_due_date: stats.nearestDueDate,
        last_activity_at: stats.lastActivityAt,
      };
    })
    .sort((a, b) => {
      if (b.balance !== a.balance) return b.balance - a.balance;
      return b.days_late - a.days_late;
    });
}
