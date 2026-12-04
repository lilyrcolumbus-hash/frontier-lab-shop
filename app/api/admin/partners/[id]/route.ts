import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { stripe } from '@/lib/stripe'
import { withStoreAdmin } from '@/lib/with-store-admin'
import { toSheetPartner, toSheetSale } from '@/lib/partners'
import { syncPartnerToSheet, syncSaleToSheet } from '@/lib/partner-sheet'

const patchSchema = z.union([
  z.object({ active: z.boolean() }),
  z.object({ markCommissionsPaid: z.literal(true) }),
])

export const PATCH = withStoreAdmin<{ params: { id: string } }>(async (req, { store }, { params }) => {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid change' }, { status: 400 })

  const partner = await prisma.partner.findUnique({ where: { id: params.id } })
  if (!partner || partner.storeId !== store.id) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if ('active' in parsed.data) {
    try {
      if (partner.stripePromotionCodeId) {
        await stripe.promotionCodes.update(partner.stripePromotionCodeId, { active: parsed.data.active })
      }
    } catch (err) {
      console.error('Stripe refused the code change for partner', partner.id, err)
      return NextResponse.json({ error: 'Stripe refused the change' }, { status: 502 })
    }
    const updated = await prisma.partner.update({ where: { id: partner.id }, data: { active: parsed.data.active } })
    await syncPartnerToSheet(toSheetPartner(updated))
    return NextResponse.json({ partner: { id: updated.id, active: updated.active } })
  }

  // Mark every unpaid, still-valid commission as paid, in one step.
  const unpaid = await prisma.order.findMany({
    where: { partnerId: partner.id, commissionPaid: false, commissionAmount: { gt: 0 }, status: { notIn: ['cancelled', 'refunded'] } },
  })
  const paidAt = new Date()
  await prisma.order.updateMany({ where: { id: { in: unpaid.map((o) => o.id) } }, data: { commissionPaid: true, commissionPaidAt: paidAt } })
  for (const order of unpaid) {
    await syncSaleToSheet(toSheetSale({ ...order, commissionPaid: true, commissionPaidAt: paidAt }, partner.code))
  }
  return NextResponse.json({ marked: unpaid.length })
}, { requireOwner: true })
