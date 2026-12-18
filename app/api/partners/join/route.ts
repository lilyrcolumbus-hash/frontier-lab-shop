import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentStore } from '@/lib/current-store'
import { IS_DEMO } from '@/lib/site-mode'
import { DEFAULT_PARTNER_COMMISSION, generateAccessToken, generatePartnerCode, partnerCanReapplyFrom, toSheetPartner } from '@/lib/partners'
import { syncPartnerToSheet } from '@/lib/partner-sheet'
import { sendNewPartnerAlert, sendPartnerReceived } from '@/lib/partner-email'
import { checkUsAddress, normalizeUsState } from '@/lib/us-address'

// Public application. Nobody is active until the owner approves it in /admin/partners; the private
// dashboard link is emailed on approval. Safeguards: a hidden honeypot field, one application per
// email, and a ceiling on applications per hour so a script cannot flood the table.
const MAX_SIGNUPS_PER_HOUR = 20

const joinSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  profileUrl: z.string().trim().url('Please enter a full link, starting with https://').max(300).refine((v) => /^https?:\/\//i.test(v), 'Please enter a full link, starting with https://'),
  payoutInfo: z.string().trim().toLowerCase().email('Please enter the email of your PayPal account').max(200),
  agree: z.literal(true),
  // Optional free sample, asked for at sign-up. Needs a product (any one in stock) and a US address.
  sample: z
    .object({
      variantId: z.string().min(1).max(60),
      shippingName: z.string().trim().min(2).max(120),
      line1: z.string().trim().min(3).max(200),
      line2: z.string().trim().max(200).optional(),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().min(2).max(60),
      postalCode: z.string().trim().min(3).max(12),
    })
    // A real US address: house number and street, city, a US state and a 5-digit ZIP.
    .superRefine((s, ctx) => {
      const errors = checkUsAddress(s)
      const first = Object.values(errors)[0]
      if (first) ctx.addIssue({ code: z.ZodIssueCode.custom, message: first })
    })
    .transform((s) => ({ ...s, state: normalizeUsState(s.state) ?? s.state }))
    .optional(),
  website: z.string().max(0).optional(), // honeypot: real people never see or fill it
})

export async function POST(req: NextRequest) {
  if (IS_DEMO) {
    return NextResponse.json({ error: 'Partner sign-up is switched off in the portfolio demo.' }, { status: 403 })
  }

  const parsed = joinSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return NextResponse.json({ error: first?.message === 'Invalid' || !first ? 'Please check the form.' : first.message }, { status: 400 })
  }
  const { name, email, payoutInfo, profileUrl } = parsed.data

  try {
    const store = await getCurrentStore()

    const recent = await prisma.partner.count({
      where: { storeId: store.id, source: 'signup', createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
    })
    if (recent >= MAX_SIGNUPS_PER_HOUR) {
      return NextResponse.json({ error: 'Too many sign-ups right now. Please try again later.' }, { status: 429 })
    }

    // One application per email. A rejected email may apply again PARTNER_REAPPLY_DAYS after the rejection.
    const existing = await prisma.partner.findFirst({ where: { storeId: store.id, email } })
    let previousRejection: { id: string; rejectedOn: Date } | null = null
    if (existing) {
      if (existing.status !== 'rejected') {
        return NextResponse.json({ error: 'This email is already registered. Check your inbox for your link.' }, { status: 409 })
      }
      const canApplyFrom = partnerCanReapplyFrom(existing)
      if (canApplyFrom > new Date()) {
        const day = canApplyFrom.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })
        return NextResponse.json({ error: `Thank you for your interest. You can apply again with this email from ${day}.` }, { status: 409 })
      }
      previousRejection = { id: existing.id, rejectedOn: existing.decidedAt ?? existing.updatedAt }
    }
    // The referral code is made from the name; the owner can change it later in the admin.
    const code = await generatePartnerCode(name)

    // Validate the sample against the real catalogue before anything is written, so a bad
    // request does not leave a half-finished sign-up behind.
    let sampleVariant: { id: string; productId: string; name: string; productName: string } | null = null
    if (parsed.data.sample) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: parsed.data.sample.variantId },
        include: { product: { select: { nameEn: true, status: true, inStock: true, storeId: true } } },
      })
      if (!variant || variant.product.storeId !== store.id || variant.product.status !== 'active' || !variant.product.inStock || variant.stock < 1) {
        return NextResponse.json({ error: 'That product is not available for a sample right now. Please pick another.' }, { status: 409 })
      }
      sampleVariant = { id: variant.id, productId: variant.productId, name: variant.name, productName: variant.product.nameEn }
    }

    // A new application replaces the old rejected one (never active, so it has no orders); its
    // rejected sample goes with it. The new row keeps a note of the earlier rejection.
    const partner = await prisma.$transaction(async (tx) => {
      if (previousRejection) await tx.partner.delete({ where: { id: previousRejection.id } })
      return tx.partner.create({
      data: {
        storeId: store.id,
        name,
        email,
        code,
        payoutInfo,
        notes: previousRejection
          ? `Profile: ${profileUrl}\nApplied before and was rejected on ${previousRejection.rejectedOn.toISOString().slice(0, 10)}.`
          : `Profile: ${profileUrl}`,
        source: 'signup',
        status: 'pending',
        active: false, // the referral link does not track sales until approved
        accessToken: generateAccessToken(),
        discountPercent: 0,
        commissionPercent: DEFAULT_PARTNER_COMMISSION,
        ...(sampleVariant && parsed.data.sample
          ? {
              samples: {
                create: {
                  storeId: store.id,
                  productId: sampleVariant.productId,
                  variantId: sampleVariant.id,
                  productName: sampleVariant.productName,
                  shippingName: parsed.data.sample.shippingName,
                  shippingLine1: parsed.data.sample.line1,
                  shippingLine2: parsed.data.sample.line2 || null,
                  shippingCity: parsed.data.sample.city,
                  shippingState: parsed.data.sample.state,
                  shippingPostalCode: parsed.data.sample.postalCode,
                },
              },
            }
          : {}),
      },
      })
    })

    // Neither the sheet nor the emails may undo an application that was already saved.
    await syncPartnerToSheet(toSheetPartner(partner))
    await sendPartnerReceived({ to: email, name })
    if (store.supportEmail) await sendNewPartnerAlert({ to: store.supportEmail, name, email, profileUrl, sampleProduct: sampleVariant?.productName })

    return NextResponse.json({ received: true, sampleRequested: Boolean(sampleVariant) })
  } catch (err) {
    // Two sign-ups racing for the same code or email hit the unique constraint.
    console.error('Partner sign-up failed', err)
    return NextResponse.json({ error: 'Could not complete the sign-up. Please try again.' }, { status: 500 })
  }
}
