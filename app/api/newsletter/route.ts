import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentStoreId } from '@/lib/current-store'
import { ensurePersonalCode, hasPaidOrder } from '@/lib/personal-codes'
import { sendWelcomeCode } from '@/lib/welcome-email'

const subscribeSchema = z.object({
  email: z.string().trim().email().max(200).transform((v) => v.toLowerCase()),
  locale: z.enum(['en', 'es']).default('en'),
})

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const parsed = subscribeSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }

  const { email, locale } = parsed.data
  let storeId: string
  let isNew: boolean
  try {
    storeId = await getCurrentStoreId()
    const existing = await prisma.newsletterSubscriber.findUnique({ where: { email }, select: { id: true } })
    isNew = !existing
    await prisma.newsletterSubscriber.upsert({
      where: { email },
      update: {},
      create: { email, locale, storeId },
    })
  } catch (err) {
    console.error('Failed to save newsletter subscriber', err)
    return NextResponse.json({ error: 'Could not save your email' }, { status: 500 })
  }

  // The 10% welcome code is for a first order only: an email that has already bought gets none.
  // A Stripe or email problem must not undo the sign-up, so failures here only leave the code out.
  try {
    if (await hasPaidOrder(storeId, email)) {
      return NextResponse.json({ ok: true, code: null, alreadyCustomer: true })
    }
    const { code, used } = await ensurePersonalCode('welcome', email)
    if (used) return NextResponse.json({ ok: true, code: null, alreadyCustomer: true })
    // Only the first sign-up sends the email, so the form cannot be used to flood someone's inbox.
    if (isNew) await sendWelcomeCode({ to: email, code, locale })
    return NextResponse.json({ ok: true, code })
  } catch (err) {
    console.error('Failed to create the welcome code', err)
    return NextResponse.json({ ok: true, code: null })
  }
}
