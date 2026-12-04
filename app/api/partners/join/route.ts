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
  payoutInfo: z.string().trim().min(3).max(200),
  agree: z.literal(true),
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
  const { name, email, payoutInfo } = parsed.data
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

    const partner = await prisma.partner.create({
      data: {
        storeId: store.id,
        name,
        email,
        code,
        payoutInfo,
        source: 'signup',
        accessToken: generateAccessToken(),
        discountPercent: 0,
        commissionPercent: DEFAULT_PARTNER_COMMISSION,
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
    if (store.supportEmail) await sendNewPartnerAlert({ to: store.supportEmail, name, email, code })
    await syncPartnerToSheet(toSheetPartner(partner))

    // The dashboard link is returned too so the person can open it right away.
    return NextResponse.json({ code, referralLink: links.home, dashboardLink: dashboardUrl(partner.accessToken) })
  } catch (err) {
    // Two sign-ups racing for the same code or email hit the unique constraint.
    console.error('Partner sign-up failed', err)
    return NextResponse.json({ error: 'Could not complete the sign-up. Please try again.' }, { status: 500 })
  }
}
