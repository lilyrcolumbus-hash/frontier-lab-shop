import { createHmac } from 'crypto'
import { stripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'

/**
 * Personal one-time discount codes (WELCOME-XXXXXX, REVIEW-XXXXXX).
 *
 * Checkout runs without a Stripe customer, and Stripe accepts a "first-time order" code for every
 * such guest session, so one shared code could be used again and again. Each person gets their own
 * code instead, redeemable once. The code is derived from the email with an HMAC, so the same email
 * always gets the same code and nothing has to be stored in our database: Stripe holds the code and
 * counts its one use.
 */
export type PersonalCodeKind = 'welcome' | 'review'

const KINDS: Record<PersonalCodeKind, { prefix: string; couponId: string; couponName: string; percentOff: number }> = {
  welcome: { prefix: 'WELCOME', couponId: 'fl-welcome-10', couponName: 'Welcome 10% (first order)', percentOff: 10 },
  review: { prefix: 'REVIEW', couponId: 'fl-review-10', couponName: 'Review thank-you 10% (next order)', percentOff: 10 },
}

/** Marks our generated codes so the admin Discounts list can leave them out. */
export const PERSONAL_CODE_METADATA_KEY = 'personal_code'

// No 0/O or 1/I, so a code read from an email is easy to type.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function personalCodeFor(kind: PersonalCodeKind, email: string): string {
  const secret = process.env.STRIPE_SECRET_KEY
  if (!secret) throw new Error('STRIPE_SECRET_KEY is not set')
  const digest = createHmac('sha256', secret).update(`${kind}:${email.trim().toLowerCase()}`).digest()
  let suffix = ''
  for (let i = 0; i < 6; i++) suffix += ALPHABET[digest[i] % ALPHABET.length]
  return `${KINDS[kind].prefix}-${suffix}`
}

async function ensureCoupon(kind: PersonalCodeKind): Promise<string> {
  const { couponId, couponName, percentOff } = KINDS[kind]
  try {
    const coupon = await stripe.coupons.retrieve(couponId)
    return coupon.id
  } catch (err) {
    if ((err as { code?: string })?.code !== 'resource_missing') throw err
  }
  try {
    const coupon = await stripe.coupons.create({ id: couponId, name: couponName, percent_off: percentOff, duration: 'once' })
    return coupon.id
  } catch {
    // Two requests at the same moment can both try to create it; the second one finds it.
    const coupon = await stripe.coupons.retrieve(couponId)
    return coupon.id
  }
}

/**
 * Returns the person's code, creating it in Stripe the first time.
 * `used` is true when the code was already redeemed (Stripe then shows it as inactive).
 * `created` is true only on the call that made the code, so the email with it goes out once.
 */
export async function ensurePersonalCode(
  kind: PersonalCodeKind,
  email: string
): Promise<{ code: string; used: boolean; created: boolean }> {
  const code = personalCodeFor(kind, email)
  const existing = await stripe.promotionCodes.list({ code, limit: 1 })
  const found = existing.data[0]
  if (found) return { code, used: !found.active, created: false }

  const coupon = await ensureCoupon(kind)
  await stripe.promotionCodes.create({
    coupon,
    code,
    max_redemptions: 1,
    metadata: { [PERSONAL_CODE_METADATA_KEY]: kind },
  })
  return { code, used: false, created: true }
}

/** When each personal code of this kind was made in Stripe, by code (newest 1,000 at most). */
export async function personalCodeDates(kind: PersonalCodeKind): Promise<Map<string, Date>> {
  const dates = new Map<string, Date>()
  const prefix = `${KINDS[kind].prefix}-`
  for await (const pc of stripe.promotionCodes.list({ limit: 100 })) {
    if (pc.code.startsWith(prefix) && pc.metadata?.[PERSONAL_CODE_METADATA_KEY] === kind) {
      dates.set(pc.code, new Date(pc.created * 1000))
    }
    if (dates.size >= 1000) break
  }
  return dates
}

/** True when this email already has a paid order in the store (so it is not a first order). */
export async function hasPaidOrder(storeId: string, email: string): Promise<boolean> {
  const order = await prisma.order.findFirst({
    where: {
      storeId,
      email: { equals: email.trim(), mode: 'insensitive' },
      status: { in: ['paid', 'fulfilled'] },
    },
    select: { id: true },
  })
  return Boolean(order)
}
