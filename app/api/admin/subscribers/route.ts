import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withStoreAdmin } from '@/lib/with-store-admin'

// The emails saved by the pop-up and the home page "Join The Community" box, newest first.
export const GET = withStoreAdmin(async (_req, { store }) => {
  const rows = await prisma.newsletterSubscriber.findMany({
    where: { storeId: store.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, email: true, locale: true, createdAt: true },
  })
  return NextResponse.json({
    subscribers: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
  })
})
