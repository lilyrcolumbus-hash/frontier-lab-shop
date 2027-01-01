// The partner sales minimum, as written in the "Program terms" on /partners. No database imports,
// so the public page, the admin and the daily job all share these numbers.
//
//  1. No minimum for the first 3 months after approval (or after the owner reactivates a link).
//  2. After that, at least 10 referred orders in the last 3 months. Orders that were refunded or
//     cancelled do not count (same rule as commissions and tiers).
//  3. Under the minimum: the partner is emailed a warning and gets 1 more month.
//  4. Still under it 1 month after the warning: the link is turned off (the partner, their sales
//     and their commissions stay). If they catch up first, the warning is cleared.

export const MIN_SALES = 10
export const MIN_SALES_FIRST_MONTHS = 3
export const MIN_SALES_WINDOW_MONTHS = 3
export const MIN_SALES_EXTRA_MONTHS = 1

/** Orders that count toward the minimum (and tiers): everything except refunded or cancelled. */
export const UNCOUNTED_ORDER_STATUSES = ['cancelled', 'refunded']

/** Same day of the month, N months later (or earlier), in UTC. Jan 31 + 1 month = Mar 3, like JavaScript dates. */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime())
  d.setUTCMonth(d.getUTCMonth() + months)
  return d
}

export interface MinSalesPartner {
  createdAt: Date
  decidedAt: Date | null
  minSalesCheckFrom: Date | null
  minSalesWarnedAt: Date | null
  minSalesDeactivatedAt: Date | null
}

/** First day the minimum applies: 3 months after approval (admin-added partners: after they were added), or after a reactivation. */
export function minSalesChecksFrom(p: MinSalesPartner): Date {
  const approvedOn = p.decidedAt ?? p.createdAt
  const start = p.minSalesCheckFrom && p.minSalesCheckFrom > approvedOn ? p.minSalesCheckFrom : approvedOn
  return addMonths(start, MIN_SALES_FIRST_MONTHS)
}

/** Start of the rolling window the sales are counted in. */
export function minSalesWindowStart(now: Date = new Date()): Date {
  return addMonths(now, -MIN_SALES_WINDOW_MONTHS)
}

/** The day the link is turned off if the partner has not caught up. */
export function minSalesDeadline(warnedAt: Date): Date {
  return addMonths(warnedAt, MIN_SALES_EXTRA_MONTHS)
}

export type MinSalesAction = 'none' | 'clear-warning' | 'warn' | 'deactivate'

/** What the daily job should do for one active, approved partner. */
export function minSalesAction(p: MinSalesPartner, salesInWindow: number, now: Date = new Date()): MinSalesAction {
  if (now < minSalesChecksFrom(p)) return p.minSalesWarnedAt ? 'clear-warning' : 'none'
  if (salesInWindow >= MIN_SALES) return p.minSalesWarnedAt ? 'clear-warning' : 'none'
  if (!p.minSalesWarnedAt) return 'warn'
  return now >= minSalesDeadline(p.minSalesWarnedAt) ? 'deactivate' : 'none'
}
