import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { withStoreAdmin } from '@/lib/with-store-admin'
import { toSheetPartner, toSheetSale } from '@/lib/partners'
import { resyncSheet } from '@/lib/partner-sheet'

// Rebuilds the Google Sheet tabs from the database — the fix when the sheet drifted or was
// down while sales came in.
export const POST = withStoreAdmin(async (_req, { store }) => {
  const partners = await prisma.partner.findMany({ where: { storeId: store.id } })
  const orders = await prisma.order.findMany({ where: { storeId: store.id, partnerId: { not: null } }, orderBy: { createdAt: 'asc' } })
  const codeById = new Map(partners.map((p) => [p.id, p.code]))
  const ok = await resyncSheet(
    partners.map(toSheetPartner),
    orders.map((o) => toSheetSale(o, codeById.get(o.partnerId ?? '') ?? ''))
  )
  if (!ok) return NextResponse.json({ error: 'Could not update the sheet. Check the Google settings and the server log.' }, { status: 502 })
  return NextResponse.json({ ok: true, partners: partners.length, sales: orders.length })
}, { requireOwner: true })
