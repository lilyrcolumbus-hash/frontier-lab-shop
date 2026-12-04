import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { moveInventory } from '@/lib/inventory'
import { recordOrderEvent } from '@/lib/order-events'
import { stripe } from '@/lib/stripe'
import { withStoreAdmin } from '@/lib/with-store-admin'
import { toSheetPartner, toSheetSale, payableCutoff, MIN_PAYOUT_CENTS, COMMISSION_HOLD_DAYS } from '@/lib/partners'
import { syncPartnerToSheet, syncSaleToSheet } from '@/lib/partner-sheet'

const patchSchema = z.union([
  z.object({ active: z.boolean() }),
  z.object({ markCommissionsPaid: z.literal(true) }),
  z.object({ sample: z.enum(['approve', 'reject']) }),
])

export const PATCH = withStoreAdmin<{ params: { id: string } }>(async (req, { store, user }, { params }) => {
  const parsed = patchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid change' }, { status: 400 })

  const partner = await prisma.partner.findUnique({ where: { id: params.id } })
  if (!partner || partner.storeId !== store.id) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if ('sample' in parsed.data) {
    const sample = await prisma.partnerSample.findUnique({ where: { partnerId: partner.id } })
    if (!sample || sample.storeId !== store.id) return NextResponse.json({ error: 'No sample request' }, { status: 404 })
    // Guards a double click: only a pending request can be decided, once.
    if (sample.status !== 'pending') return NextResponse.json({ error: `This sample is already ${sample.status}.` }, { status: 409 })

    if (parsed.data.sample === 'reject') {
      await prisma.partnerSample.update({ where: { id: sample.id }, data: { status: 'rejected', decidedAt: new Date() } })
      return NextResponse.json({ sample: 'rejected' })
    }

    const variant = await prisma.productVariant.findUnique({ where: { id: sample.variantId }, include: { product: { select: { images: true } } } })
    if (!variant || variant.stock < 1) {
      return NextResponse.json({ error: 'That product is out of stock now. Reject it, or restock and try again.' }, { status: 409 })
    }

    // A $0 order, so the sample ships like any order and shows in the orders list. It carries no
    // partnerId: a free sample is not a sale and must never earn commission.
    const order = await prisma.order.create({
      data: {
        storeId: store.id,
        email: partner.email.toLowerCase(),
        status: 'paid',
        subtotal: 0,
        total: 0,
        shippingName: sample.shippingName,
        shippingLine1: sample.shippingLine1,
        shippingLine2: sample.shippingLine2 ?? undefined,
        shippingCity: sample.shippingCity,
        shippingState: sample.shippingState,
        shippingPostalCode: sample.shippingPostalCode,
        shippingCountry: 'US',
        items: {
          create: [{
            storeId: store.id,
            productId: sample.productId,
            variantId: sample.variantId,
            name: `${sample.productName} (free partner sample)`,
            price: 0,
            quantity: 1,
            image: variant.product.images[0] ?? '',
          }],
        },
      },
    })
    await moveInventory([{ variantId: sample.variantId, quantity: 1 }], -1)
    await prisma.partnerSample.update({ where: { id: sample.id }, data: { status: 'approved', orderId: order.id, decidedAt: new Date() } })
    await recordOrderEvent({
      orderId: order.id,
      storeId: store.id,
      type: 'note',
      message: `FREE PARTNER SAMPLE for ${partner.name} (${partner.code}) — not charged`,
      actorEmail: user.email,
    })
    return NextResponse.json({ sample: 'approved', orderId: order.id })
  }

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
    where: {
      partnerId: partner.id,
      commissionPaid: false,
      commissionAmount: { gt: 0 },
      status: { notIn: ['cancelled', 'refunded'] },
      createdAt: { lte: payableCutoff() }, // still inside the return window = not payable yet
    },
  })
  const payable = unpaid.reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
  if (payable < MIN_PAYOUT_CENTS) {
    return NextResponse.json(
      { error: `Nothing to pay yet: ${(payable / 100).toFixed(2)} USD is payable (orders older than ${COMMISSION_HOLD_DAYS} days) and the minimum is ${(MIN_PAYOUT_CENTS / 100).toFixed(2)} USD.` },
      { status: 409 }
    )
  }
  const paidAt = new Date()
  await prisma.order.updateMany({ where: { id: { in: unpaid.map((o) => o.id) } }, data: { commissionPaid: true, commissionPaidAt: paidAt } })
  for (const order of unpaid) {
    await syncSaleToSheet(toSheetSale({ ...order, commissionPaid: true, commissionPaidAt: paidAt }, partner.code))
  }
  return NextResponse.json({ marked: unpaid.length })
}, { requireOwner: true })
