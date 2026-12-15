import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { prisma } from '@/lib/prisma'
import { moveInventory } from '@/lib/inventory'
import { recordOrderEvent } from '@/lib/order-events'
import { sendOrderConfirmation } from '@/lib/order-email'
import { getCurrentStoreId } from '@/lib/current-store'
import { calculateCommission, effectiveCommissionPercent, startOfMonth, toSheetSale } from '@/lib/partners'
import { syncSaleToSheet } from '@/lib/partner-sheet'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2024-06-20' })

export async function POST(req: NextRequest) {
  const signature = req.headers.get('stripe-signature')
  const body = await req.text()

  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid signature'
    console.error('Stripe webhook signature verification failed:', message)
    return NextResponse.json({ error: `Webhook signature verification failed: ${message}` }, { status: 400 })
  }

  if (event.type !== 'checkout.session.completed') {
    return NextResponse.json({ received: true })
  }

  const session = event.data.object as Stripe.Checkout.Session

  try {
    await recordOrder(session)
  } catch (err) {
    console.error('Failed to record order for session', session.id, err)
    return NextResponse.json({ error: 'Failed to record order' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}

async function recordOrder(session: Stripe.Checkout.Session) {
  const paymentIntentId =
    typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id

  const existing = paymentIntentId
    ? await prisma.order.findFirst({ where: { stripePaymentIntentId: paymentIntentId } })
    : null
  if (existing) return // already recorded (webhook retry)

  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
    expand: ['data.price.product'],
    limit: 100,
  })

  // Stripe moved shipping_details into collected_information in API version 2025-03-31.basil,
  // and a webhook event follows the endpoint's own API version, not this file's. Read both places
  // so the street, city and state are never lost. customer_details is only the billing fallback
  // (often just a ZIP code and country), which is what reached the first order's email.
  const collected = (
    session as unknown as {
      collected_information?: { shipping_details?: typeof session.shipping_details } | null
    }
  ).collected_information
  const shipping = session.shipping_details ?? collected?.shipping_details ?? session.customer_details
  const address = shipping?.address

  const items = lineItems.data.map((item) => {
    const product = item.price?.product as Stripe.Product | undefined
    const metadata = product?.metadata ?? {}
    return {
      productId: metadata.productId ?? 'unknown',
      variantId: metadata.variantId ?? 'unknown',
      name: item.description ?? product?.name ?? 'Unknown item',
      price: item.price?.unit_amount ?? 0,
      quantity: item.quantity ?? 1,
      image: product?.images?.[0] ?? '',
    }
  })

  // Resolve the store from the real ProductVariant, never from Stripe metadata directly —
  // same "don't trust the client" principle already applied to price in app/api/checkout/route.ts.
  const firstVariantId = items.find((i) => i.variantId !== 'unknown')?.variantId
  const variant = firstVariantId
    ? await prisma.productVariant.findUnique({ where: { id: firstVariantId }, select: { storeId: true } })
    : null
  const storeId = variant?.storeId ?? (await getCurrentStoreId())

  // Attribute the sale to a collaborator. The id comes from session metadata we set ourselves,
  // but is re-checked against the database (same store, still exists) before it is used.
  const partnerId = session.metadata?.partner_id
  const partner = partnerId ? await prisma.partner.findUnique({ where: { id: partnerId } }) : null
  const customerEmail = session.customer_details?.email?.toLowerCase()
  // A partner buying through their own link earns nothing on it.
  const validPartner =
    partner && partner.storeId === storeId && partner.email.toLowerCase() !== customerEmail ? partner : null
  // Tier: referred orders already recorded this month (refunded/cancelled ones don't count).
  const ordersThisMonth = validPartner
    ? await prisma.order.count({
        where: { partnerId: validPartner.id, createdAt: { gte: startOfMonth() }, status: { notIn: ['cancelled', 'refunded'] } },
      })
    : 0
  const appliedPercent = validPartner ? effectiveCommissionPercent(validPartner.commissionPercent, ordersThisMonth) : 0
  const commissionAmount = validPartner
    ? calculateCommission(session.amount_subtotal ?? 0, session.total_details?.amount_discount ?? 0, appliedPercent)
    : null

  const order = await prisma.order.create({
    data: {
      storeId,
      ...(validPartner ? { partnerId: validPartner.id, commissionAmount } : {}),
      email: session.customer_details?.email?.toLowerCase() ?? 'unknown@frontierlab.com',
      status: 'paid',
      subtotal: session.amount_subtotal ?? 0,
      shipping: session.total_details?.amount_shipping ?? 0,
      tax: session.total_details?.amount_tax ?? 0,
      total: session.amount_total ?? 0,
      stripePaymentIntentId: paymentIntentId,
      shippingName: shipping?.name ?? '',
      shippingLine1: address?.line1 ?? '',
      shippingLine2: address?.line2 ?? undefined,
      shippingCity: address?.city ?? '',
      shippingState: address?.state ?? '',
      shippingPostalCode: address?.postal_code ?? '',
      shippingCountry: address?.country ?? '',
      items: {
        create: items.map((i) => ({ ...i, storeId })),
      },
    },
    include: { items: true, store: { select: { name: true, supportEmail: true } } },
  })

  await moveInventory(items, -1)

  if (validPartner) {
    await recordOrderEvent({
      orderId: order.id,
      storeId,
      type: 'note',
      message: `Sale from collaborator ${validPartner.name} (${validPartner.code}) — commission ${((commissionAmount ?? 0) / 100).toFixed(2)} USD (${appliedPercent}%)`,
    })
    // A Sheets failure is logged inside and never fails the order.
    await syncSaleToSheet(toSheetSale(order, validPartner.code))
  }

  await recordOrderEvent({
    orderId: order.id,
    storeId,
    type: 'placed',
    message: `Order placed and paid — ${(order.total / 100).toFixed(2)} USD`,
  })

  // The payment already succeeded, so a failed email must never fail the webhook: Stripe would
  // retry and the guard above would skip it, leaving the order without its stock movement.
  // A failure is logged here and the admin can re-send from the order page.
  const emailed = await sendOrderConfirmation({
    ...order,
    orderId: order.id,
    storeName: order.store.name,
    supportEmail: order.store.supportEmail,
  })
  await recordOrderEvent({
    orderId: order.id,
    storeId,
    type: 'email',
    message: emailed.ok
      ? `Confirmation email sent to ${order.email}`
      : `Confirmation email could not be sent — ${emailed.error}`,
  })

  return order
}
