import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { IS_DEMO } from '@/lib/site-mode'
import { dashboardUrl, toSheetPartner } from '@/lib/partners'
import { syncPartnerToSheet } from '@/lib/partner-sheet'
import { sendPartnerLinkTurnedOff, sendPartnerMinimumWarning } from '@/lib/partner-email'
import {
  MIN_SALES,
  MIN_SALES_WINDOW_MONTHS,
  UNCOUNTED_ORDER_STATUSES,
  minSalesAction,
  minSalesDeadline,
  minSalesWindowStart,
} from '@/lib/partner-minimum'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Daily partner sales-minimum check (schedule in vercel.json). Vercel Cron calls it with
 * "Authorization: Bearer <CRON_SECRET>"; without that secret configured it refuses to run, so
 * nobody else can trigger emails or turn links off.
 *
 * Every step is safe to repeat: a warning is recorded only after its email went out, and a link
 * is turned off only after Stripe accepted it, so a failed step simply runs again tomorrow.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET is not set' }, { status: 500 })
  if (req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (IS_DEMO) return NextResponse.json({ skipped: 'demo site' })

  const now = new Date()
  const windowStart = minSalesWindowStart(now)
  const partners = await prisma.partner.findMany({ where: { status: 'approved', active: true } })
  const result = { checked: partners.length, warned: 0, turnedOff: 0, cleared: 0, failed: 0 }

  for (const partner of partners) {
    try {
      const salesCount = await prisma.order.count({
        where: { partnerId: partner.id, createdAt: { gte: windowStart }, status: { notIn: UNCOUNTED_ORDER_STATUSES } },
      })
      const action = minSalesAction(partner, salesCount, now)

      if (action === 'clear-warning') {
        await prisma.partner.update({ where: { id: partner.id }, data: { minSalesWarnedAt: null } })
        result.cleared++
      } else if (action === 'warn') {
        const sent = await sendPartnerMinimumWarning({
          to: partner.email,
          name: partner.name,
          salesCount,
          minSales: MIN_SALES,
          windowMonths: MIN_SALES_WINDOW_MONTHS,
          deadline: minSalesDeadline(now),
          dashboardLink: dashboardUrl(partner.accessToken),
        })
        // The terms promise a notice first: no email, no warning (it is tried again tomorrow).
        if (!sent) throw new Error('warning email was not sent')
        await prisma.partner.update({ where: { id: partner.id }, data: { minSalesWarnedAt: now } })
        result.warned++
      } else if (action === 'deactivate') {
        if (partner.stripePromotionCodeId) {
          await stripe.promotionCodes.update(partner.stripePromotionCodeId, { active: false })
        }
        const updated = await prisma.partner.update({
          where: { id: partner.id },
          data: { active: false, minSalesDeactivatedAt: now },
        })
        await syncPartnerToSheet(toSheetPartner(updated))
        await sendPartnerLinkTurnedOff({
          to: partner.email,
          name: partner.name,
          salesCount,
          minSales: MIN_SALES,
          windowMonths: MIN_SALES_WINDOW_MONTHS,
          warnedAt: partner.minSalesWarnedAt ?? now,
          dashboardLink: dashboardUrl(partner.accessToken),
        })
        result.turnedOff++
      }
    } catch (err) {
      console.error('[partner-minimum] could not process partner', partner.id, err)
      result.failed++
    }
  }

  console.log('[partner-minimum]', result)
  return NextResponse.json(result)
}
