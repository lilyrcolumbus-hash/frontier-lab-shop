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
