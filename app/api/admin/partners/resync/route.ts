import { NextResponse } from 'next/server'
import { withStoreAdmin } from '@/lib/with-store-admin'
import { resyncSheetFromDb } from '@/lib/partners'

// Makes the Google Sheet match the database: writes every partner and sale, and removes rows
// for partners or orders that no longer exist (for example, deleted straight in Supabase).
export const POST = withStoreAdmin(async (_req, { store }) => {
  const result = await resyncSheetFromDb(store.id)
  if (!result) return NextResponse.json({ error: 'Could not update the sheet. Check the Google settings and the server log.' }, { status: 502 })
  return NextResponse.json({ ok: true, ...result })
}, { requireOwner: true })
