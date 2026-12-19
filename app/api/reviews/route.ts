import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentStoreId } from '@/lib/current-store'
import { ensurePersonalCode } from '@/lib/personal-codes'

const reviewSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10).max(2000),
  productName: z.string().trim().max(200).optional(),
  locale: z.enum(['en', 'es']).default('en'),
})

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  const parsed = reviewSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid review data' }, { status: 400 })
  }

  try {
    await prisma.review.create({ data: { ...parsed.data, storeId: await getCurrentStoreId() } })
  } catch (err) {
    console.error('Failed to save review', err)
    return NextResponse.json({ error: 'Could not save your review' }, { status: 500 })
  }

  // A personal 10% code for the next order, one per email and usable once. More reviews from the
  // same email give back the same code, so reviewing again does not earn a second discount.
  try {
    const { code, used } = await ensurePersonalCode('review', parsed.data.email)
    return NextResponse.json({ code: used ? null : code, alreadyUsed: used })
  } catch (err) {
    console.error('Failed to create the review code', err)
    return NextResponse.json({ code: null })
  }
}
