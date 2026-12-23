import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { resyncSheetFromDb } from '@/lib/partners'

// Daily Vercel cron (see vercel.json): keeps the partners Google Sheet matching the database even
// when rows are changed or deleted straight in Supabase, where the website sends no update.
// Vercel sends CRON_SECRET as a bearer token; without it set, every request is refused.
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }
  const store = await prisma.store.findUnique({ where: { slug: process.env.STORE_SLUG ?? 'frontier-lab' } })
  if (!store) return NextResponse.json({ error: 'Store not found' }, { status: 404 })
  const result = await resyncSheetFromDb(store.id)
  if (!result) return NextResponse.json({ error: 'Could not update the sheet' }, { status: 502 })
  return NextResponse.json({ ok: true, ...result })
}
