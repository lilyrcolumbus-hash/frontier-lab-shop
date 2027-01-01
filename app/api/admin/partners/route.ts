import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { withStoreAdmin } from '@/lib/with-store-admin'
import { dashboardUrl, generateAccessToken, partnerCanReapplyFrom, partnerLinks, payableCutoff, toSheetPartner, RESERVED_PARTNER_CODES } from '@/lib/partners'
import { syncPartnerToSheet } from '@/lib/partner-sheet'
import { sendPartnerWelcome } from '@/lib/partner-email'
import { MIN_SALES, minSalesChecksFrom, minSalesDeadline, minSalesWindowStart } from '@/lib/partner-minimum'

const createPartnerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  code: z.string().trim().min(3).max(40).regex(/^[A-Z0-9-]+$/i, 'Letters, numbers and - only'),
  discountPercent: z.coerce.number().int().min(0).max(100).default(0),
  commissionPercent: z.coerce.number().int().min(0).max(100),
  notes: z.string().trim().max(1000).default(''),
  payoutInfo: z.string().trim().max(200).default(''),
})

export const GET = withStoreAdmin(async (_req, { store }) => {
  const partners = await prisma.partner.findMany({
    where: { storeId: store.id },
    orderBy: { createdAt: 'desc' },
    include: { samples: true },
  })

  // One query for every partner's sales: orders that were not cancelled or refunded.
  const orders = await prisma.order.findMany({
    where: { storeId: store.id, partnerId: { not: null } },
    select: { partnerId: true, subtotal: true, status: true, commissionAmount: true, commissionPaid: true, createdAt: true },
  })

  const windowStart = minSalesWindowStart()
  const rows = partners.map((partner) => {
    const own = orders.filter((o) => o.partnerId === partner.id && !['cancelled', 'refunded'].includes(o.status))
    const earned = own.reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
    const paid = own.filter((o) => o.commissionPaid).reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
    // Payable = unpaid commission on orders past the hold period; the rest is still maturing.
    const cutoff = payableCutoff()
    const ready = own.filter((o) => !o.commissionPaid && o.createdAt <= cutoff).reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
    return {
      id: partner.id,
      name: partner.name,
      email: partner.email,
      code: partner.code,
      discountPercent: partner.discountPercent,
      commissionPercent: partner.commissionPercent,
      active: partner.active,
      status: partner.status,
      createdAt: partner.createdAt,
      source: partner.source,
      decidedAt: partner.decidedAt,
      canApplyAgainFrom: partner.status === 'rejected' ? partnerCanReapplyFrom(partner) : null,
      salesCount: own.length,
      revenue: own.reduce((sum, o) => sum + o.subtotal, 0),
      commissionEarned: earned,
      commissionPaid: paid,
      commissionOwed: earned - paid,
      commissionReady: ready,
      commissionPending: earned - paid - ready,
      canPayNow: ready > 0,
      minSales: {
        required: MIN_SALES,
        salesInWindow: own.filter((o) => o.createdAt >= windowStart).length,
        checksFrom: minSalesChecksFrom(partner),
        warnedAt: partner.minSalesWarnedAt,
        deadline: partner.minSalesWarnedAt ? minSalesDeadline(partner.minSalesWarnedAt) : null,
        turnedOffAt: partner.minSalesDeactivatedAt,
      },
      payoutInfo: partner.payoutInfo,
      notes: partner.notes,
      links: partnerLinks(partner.code),
      // Only approved partners have a dashboard worth sharing; the link is their private secret.
      dashboardLink: partner.status === 'approved' ? dashboardUrl(partner.accessToken) : null,
      sample: partner.samples[0]
        ? {
            status: partner.samples[0].status,
            productName: partner.samples[0].productName,
            orderId: partner.samples[0].orderId,
            address: [
              partner.samples[0].shippingName,
              partner.samples[0].shippingLine1,
              partner.samples[0].shippingLine2,
              `${partner.samples[0].shippingCity}, ${partner.samples[0].shippingState} ${partner.samples[0].shippingPostalCode}`,
            ].filter(Boolean).join(' · '),
          }
        : null,
    }
  })

  return NextResponse.json({
    partners: rows,
    sheetConfigured: Boolean(process.env.PARTNERS_SHEET_ID && process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL),
  })
}, { requireOwner: true })

export const POST = withStoreAdmin(async (req, { store }) => {
  const body = await req.json().catch(() => null)
  const parsed = createPartnerSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid partner', details: parsed.error.flatten() }, { status: 400 })
  }
  const { name, email, discountPercent, commissionPercent, notes, payoutInfo } = parsed.data
  const code = parsed.data.code.toUpperCase()

  if (RESERVED_PARTNER_CODES.has(code)) {
    return NextResponse.json({ error: 'That code is reserved. Pick another one.' }, { status: 409 })
  }
  if (await prisma.partner.findUnique({ where: { code } })) {
    return NextResponse.json({ error: 'That code is already in use' }, { status: 409 })
  }

  // By default a partner only attributes sales (no customer discount: the store-wide first-order
  // discount lives in /admin/discounts). Only when a discount is set do we create a Stripe code,
  // rolling the coupon back if the code itself is refused.
  let promotionCodeId: string | null = null
  if (discountPercent > 0) {
    const coupon = await stripe.coupons.create({ percent_off: discountPercent, duration: 'forever', name: `Partner ${code}` })
    try {
      const promotionCode = await stripe.promotionCodes.create({ coupon: coupon.id, code })
      promotionCodeId = promotionCode.id
    } catch (err) {
      await stripe.coupons.del(coupon.id).catch((cleanupErr) => console.error('Could not remove orphan coupon', cleanupErr))
      const message = err instanceof Error ? err.message : 'Stripe refused the code'
      return NextResponse.json({ error: message }, { status: 400 })
    }
  }

  try {
    const partner = await prisma.partner.create({
      data: { storeId: store.id, name, email, code, discountPercent, commissionPercent, notes, payoutInfo, stripePromotionCodeId: promotionCodeId, accessToken: generateAccessToken() },
    })
    await syncPartnerToSheet(toSheetPartner(partner))
    // Same welcome email an approved applicant gets. It must not undo a partner that was already saved.
    const emailed = await sendPartnerWelcome({
      to: partner.email,
      name: partner.name,
      code: partner.code,
      commissionPercent: partner.commissionPercent,
      referralLink: partnerLinks(partner.code).home,
      dashboardLink: dashboardUrl(partner.accessToken),
    })
    return NextResponse.json({ partner: { id: partner.id, code: partner.code, links: partnerLinks(partner.code) }, emailed })
  } catch (err) {
    // The code exists in Stripe but not in our database: deactivate it so it cannot be redeemed.
    if (promotionCodeId) await stripe.promotionCodes.update(promotionCodeId, { active: false }).catch((cleanupErr) => console.error('Could not deactivate orphan code', cleanupErr))
    console.error('Could not save partner', err)
    return NextResponse.json({ error: 'Could not save the partner' }, { status: 500 })
  }
}, { requireOwner: true })
