import { randomBytes } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { SITE_URL } from '@/lib/site-url'

export { REF_CODE_PATTERN, REF_CODE_STORAGE_KEY, normalizeRefCode } from '@/lib/ref-code'
import { normalizeRefCode } from '@/lib/ref-code'

/** An active partner by code, or null. Never throws on unknown input. */
export async function findActivePartnerByCode(code: unknown) {
  const normalized = normalizeRefCode(code)
  if (!normalized) return null
  const partner = await prisma.partner.findUnique({ where: { code: normalized } })
  return partner && partner.active ? partner : null
}

/**
 * Commission in cents: the partner's percent of what the customer paid for the goods — subtotal
 * after the discount, with shipping and tax left out. Computed once when the order is recorded.
 */
export function calculateCommission(subtotalCents: number, discountCents: number, percent: number): number {
  const base = Math.max(0, subtotalCents - Math.max(0, discountCents))
  return Math.round((base * percent) / 100)
}

export function partnerLinks(code: string): { home: string; shop: string } {
  return { home: `${SITE_URL}/?ref=${code}`, shop: `${SITE_URL}/shop?ref=${code}` }
}

// --- Mapping DB rows to sheet rows (kept here so routes and the webhook share one definition) ---
import type { Order, Partner } from '@prisma/client'
import type { SheetPartner, SheetSale } from '@/lib/partner-sheet'

export function toSheetPartner(partner: Partner): SheetPartner {
  return {
    code: partner.code,
    name: partner.name,
    email: partner.email,
    referralLink: partnerLinks(partner.code).home,
    discountPercent: partner.discountPercent,
    commissionPercent: partner.commissionPercent,
    active: partner.active,
    createdAt: partner.createdAt,
  }
}

export function toSheetSale(order: Order, partnerCode: string): SheetSale {
  return {
    orderId: order.id,
    createdAt: order.createdAt,
    partnerCode,
    subtotal: order.subtotal,
    discount: 0,
    commission: order.commissionAmount,
    status: order.status,
    commissionPaid: order.commissionPaid,
    commissionPaidAt: order.commissionPaidAt,
  }
}

/** Starting commission for partners who sign up on their own. Admin-created partners set their own. */
export const DEFAULT_PARTNER_COMMISSION = 15

/**
 * Volume tiers, counted per calendar month in referred orders. A higher rate applies only to the
 * sales that come AFTER the threshold is reached, and tiers reset every month.
 */
export const PARTNER_TIERS = [
  { minOrders: 30, percent: 25 },
  { minOrders: 10, percent: 20 },
] as const

/**
 * Rate for the next sale: the partner's own rate, or the tier reached by their orders already
 * recorded this month, whichever is higher (so a rate set by hand is never lowered).
 */
export function effectiveCommissionPercent(basePercent: number, ordersThisMonth: number): number {
  const tier = PARTNER_TIERS.find((t) => ordersThisMonth >= t.minOrders)
  return Math.max(basePercent, tier?.percent ?? 0)
}

/** First instant of the current calendar month (UTC). */
export function startOfMonth(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/** Codes nobody may claim: they would read as official or collide with real routes/codes. */
export const RESERVED_PARTNER_CODES = new Set([
  'ADMIN', 'FRONTIER', 'FRONTIERLAB', 'FL', 'STORE', 'SHOP', 'TEAM', 'STAFF', 'SUPPORT', 'HELP',
  'TEST', 'DEMO', 'REVIEW15', 'WELCOME', 'FREE', 'SALE', 'PARTNER', 'PARTNERS', 'API', 'WWW',
])

export function dashboardUrl(accessToken: string): string {
  return `${SITE_URL}/partners/dashboard/${accessToken}`
}

/** 192 random bits, URL-safe: the secret in a partner's private dashboard link. */
export function generateAccessToken(): string {
  return randomBytes(24).toString('base64url')
}

/** A commission becomes payable once its order is older than this: the store's return window. */
export const COMMISSION_HOLD_DAYS = 30
/** Nothing is paid out until the payable total reaches this, in cents. */
export const MIN_PAYOUT_CENTS = 2500

export function payableCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - COMMISSION_HOLD_DAYS * 24 * 60 * 60 * 1000)
}
