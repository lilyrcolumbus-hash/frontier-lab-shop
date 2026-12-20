import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withStoreAdmin } from '@/lib/with-store-admin'
import { personalCodeDates, personalCodeFor } from '@/lib/personal-codes'

// The emails saved by the pop-up and the home page "Join The Community" box, newest first.
// "Joined" is when the email was first saved. An email that joined from the home page box before the
// pop-up existed keeps that first date, so the welcome code's own date (from Stripe) is shown too.
export const GET = withStoreAdmin(async (_req, { store }) => {
  const rows = await prisma.newsletterSubscriber.findMany({
    where: { storeId: store.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, email: true, locale: true, createdAt: true },
  })

  let codeDates = new Map<string, Date>()
  try {
    codeDates = await personalCodeDates('welcome')
  } catch (err) {
    console.error('Could not read welcome codes from Stripe', err)
  }

  return NextResponse.json({
    subscribers: rows.map((r) => {
      const code = personalCodeFor('welcome', r.email)
      const codeAt = codeDates.get(code)
      return {
        ...r,
        createdAt: r.createdAt.toISOString(),
        welcomeCode: codeAt ? code : null,
        welcomeCodeAt: codeAt ? codeAt.toISOString() : null,
      }
    }),
  })
})
