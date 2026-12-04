import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentStore } from '@/lib/current-store'
import { IS_DEMO } from '@/lib/site-mode'
import { DEFAULT_PARTNER_COMMISSION, generateAccessToken, RESERVED_PARTNER_CODES, dashboardUrl, partnerLinks, toSheetPartner } from '@/lib/partners'
import { syncPartnerToSheet } from '@/lib/partner-sheet'
import { sendNewPartnerAlert, sendPartnerWelcome } from '@/lib/partner-email'

// Public self-service sign-up. No login: the partner gets a private dashboard link by email.
// Safeguards instead of a manual approval step: a hidden honeypot field, one partner per email,
// reserved codes, and a ceiling on sign-ups per hour so a script cannot flood the table.
const MAX_SIGNUPS_PER_HOUR = 20

const joinSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  code: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9-]+$/, 'Use letters, numbers and dashes only'),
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
  const code = parsed.data.code.toUpperCase()

  if (RESERVED_PARTNER_CODES.has(code)) {
    return NextResponse.json({ error: 'That code is not available. Please choose another.' }, { status: 409 })
  }

  try {
    const store = await getCurrentStore()

    const recent = await prisma.partner.count({
      where: { storeId: store.id, source: 'signup', createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
    })
    if (recent >= MAX_SIGNUPS_PER_HOUR) {
      return NextResponse.json({ error: 'Too many sign-ups right now. Please try again later.' }, { status: 429 })
    }

    if (await prisma.partner.findFirst({ where: { storeId: store.id, email } })) {
      return NextResponse.json({ error: 'This email is already registered. Check your inbox for your link.' }, { status: 409 })
    }
    if (await prisma.partner.findUnique({ where: { code } })) {
      return NextResponse.json({ error: 'That code is taken. Please choose another.' }, { status: 409 })
    }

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

    const partner = await prisma.partner.create({
      data: {
        storeId: store.id,
        name,
        email,
        code,
        payoutInfo,
        notes: `Profile: ${profileUrl}`,
        source: 'signup',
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

    const links = partnerLinks(code)
    // Neither the email nor the sheet may undo a sign-up that already succeeded.
    await sendPartnerWelcome({
      to: email,
      name,
      code,
      commissionPercent: partner.commissionPercent,
      referralLink: links.home,
      dashboardLink: dashboardUrl(partner.accessToken),
    })
    if (store.supportEmail) await sendNewPartnerAlert({ to: store.supportEmail, name, email, code, sampleProduct: sampleVariant?.productName })
    await syncPartnerToSheet(toSheetPartner(partner))

    // The dashboard link is returned too so the person can open it right away.
    return NextResponse.json({ code, sampleRequested: Boolean(sampleVariant), referralLink: links.home, dashboardLink: dashboardUrl(partner.accessToken) })
  } catch (err) {
    // Two sign-ups racing for the same code or email hit the unique constraint.
    console.error('Partner sign-up failed', err)
    return NextResponse.json({ error: 'Could not complete the sign-up. Please try again.' }, { status: 500 })
  }
}
