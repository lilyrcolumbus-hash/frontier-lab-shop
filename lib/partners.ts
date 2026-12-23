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
import { syncSaleToSheet, resyncSheet } from '@/lib/partner-sheet'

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
    status: partner.status,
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
/** Days after a rejection before the same email may apply again (the rejection email says so). */
export const PARTNER_REAPPLY_DAYS = 90

/** The first day a rejected email may apply again. Older rows have no decidedAt, so updatedAt stands in. */
export function partnerCanReapplyFrom(partner: { decidedAt: Date | null; updatedAt: Date }): Date {
  const rejectedOn = partner.decidedAt ?? partner.updatedAt
  return new Date(rejectedOn.getTime() + PARTNER_REAPPLY_DAYS * 24 * 60 * 60 * 1000)
}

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

/**
 * A free referral code built from a partner's name: letters and digits only, up to 12 characters,
 * with a number added when the code is reserved, too short or already taken.
 */
export async function generatePartnerCode(name: string): Promise<string> {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
  const stem = base.length >= 3 ? base : `FRIEND${base}`.slice(0, 12)
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? stem : `${stem}${attempt + 1}`
    if (RESERVED_PARTNER_CODES.has(candidate)) continue
    if (!(await prisma.partner.findUnique({ where: { code: candidate } }))) return candidate
  }
  return `${stem.slice(0, 8)}${randomBytes(3).toString('hex').toUpperCase()}`
}

export function dashboardUrl(accessToken: string): string {
  return `${SITE_URL}/partners/dashboard/${accessToken}`
}

/** 192 random bits, URL-safe: the secret in a partner's private dashboard link. */
export function generateAccessToken(): string {
  return randomBytes(24).toString('base64url')
}

/** A commission becomes payable once its order is older than this: the store's return window. */
export const COMMISSION_HOLD_DAYS = 30

export function payableCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - COMMISSION_HOLD_DAYS * 24 * 60 * 60 * 1000)
}

/**
 * Mirrors an order's new status (for example refunded or cancelled) to the partner sheet.
 * Does nothing for orders without a partner. Never throws, so it cannot undo the change itself.
 */
export async function syncOrderStatusToSheet(order: Order): Promise<void> {
  if (!order.partnerId) return
  try {
    const partner = await prisma.partner.findUnique({ where: { id: order.partnerId }, select: { code: true } })
    if (partner) await syncSaleToSheet(toSheetSale(order, partner.code))
  } catch (err) {
    console.error('[partner-sheet] order status sync failed', order.id, err)
  }
}

/**
 * Rebuilds the partners Google Sheet from the database for one store: writes every partner and
 * attributed sale, and removes sheet rows whose partner or order no longer exists. Used by the
 * admin "Resync sheet" button and the daily cron, so a row deleted straight in Supabase also
 * leaves the sheet. Returns the counts, or null when the sheet could not be updated.
 */
export async function resyncSheetFromDb(storeId: string): Promise<{ partners: number; sales: number } | null> {
  const partners = await prisma.partner.findMany({ where: { storeId } })
  const orders = await prisma.order.findMany({ where: { storeId, partnerId: { not: null } }, orderBy: { createdAt: 'asc' } })
  const codeById = new Map(partners.map((p) => [p.id, p.code]))
  const ok = await resyncSheet(
    partners.map(toSheetPartner),
    orders.map((o) => toSheetSale(o, codeById.get(o.partnerId ?? '') ?? ''))
  )
  return ok ? { partners: partners.length, sales: orders.length } : null
}
