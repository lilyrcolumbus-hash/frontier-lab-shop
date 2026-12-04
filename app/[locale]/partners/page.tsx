import { setRequestLocale } from 'next-intl/server'
import { prisma } from '@/lib/prisma'
import { JoinForm } from '@/components/partners/JoinForm'
import { DEFAULT_PARTNER_COMMISSION, COMMISSION_HOLD_DAYS, MIN_PAYOUT_CENTS, PARTNER_TIERS } from '@/lib/partners'
import { IS_DEMO } from '@/lib/site-mode'

export const metadata = {
  title: 'Partner Program',
  description: 'Share Frontier Lab with your audience and earn a commission on every sale.',
}

export const dynamic = 'force-dynamic' // the sample list follows live stock

export default async function PartnersPage({ params }: { params: { locale: string } }) {
  setRequestLocale(params.locale)

  // Any active product that is in stock can be requested as a sample.
  const variants = IS_DEMO
    ? []
    : await prisma.productVariant.findMany({
        where: { stock: { gte: 1 }, product: { status: 'active', inStock: true } },
        select: { id: true, name: true, product: { select: { nameEn: true } } },
        orderBy: { product: { nameEn: 'asc' } },
      })
  const sampleOptions = variants.map((v) => ({
    variantId: v.id,
    label: v.name && v.name !== 'Default' ? `${v.product.nameEn} — ${v.name}` : v.product.nameEn,
  }))

  return (
    <div className="pt-20 min-h-screen">
      <div className="border-b border-ds-border bg-surface py-16">
        <div className="max-w-xl mx-auto px-4 sm:px-6">
          <span className="inline-block font-mono text-[10px] uppercase tracking-[0.25em] px-3 py-1 border border-amber/30 text-amber mb-4">
            Partner Program
          </span>
          <h1 className="font-heading font-medium text-3xl sm:text-4xl tracking-tight text-cream">
            Earn {DEFAULT_PARTNER_COMMISSION}% on every sale you bring
          </h1>
          <p className="mt-3 text-cream-muted leading-relaxed">
            Love growing mushrooms and talking about it? Get your own link in two minutes. When someone buys through it,
            you earn {DEFAULT_PARTNER_COMMISSION}% of the order subtotal, automatically tracked, with a private dashboard to see every sale.
            Sell more and your rate grows: {PARTNER_TIERS[1].percent}% from {PARTNER_TIERS[1].minOrders} orders in a month, {PARTNER_TIERS[0].percent}% from {PARTNER_TIERS[0].minOrders}. Tiers reset each month.
          </p>
        </div>
      </div>

      <div className="max-w-xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <ol className="space-y-3 text-sm text-cream-muted">
          <li><span className="text-cream font-semibold">1. Sign up below.</span> Pick your code and tell us where to pay you.</li>
          <li><span className="text-cream font-semibold">2. Share your link.</span> It works on any page: the shop, a product, a guide.</li>
          <li><span className="text-cream font-semibold">3. Get paid.</span> Each commission becomes payable {COMMISSION_HOLD_DAYS} days after the order, once the return window has passed. We pay once a month by PayPal when you have at least ${MIN_PAYOUT_CENTS / 100} payable, and your private dashboard shows what is maturing, ready and paid.</li>
        </ol>

        <section className="space-y-4">
          <h2 className="font-heading font-medium text-xl tracking-tight text-cream">How you earn</h2>
          <table className="w-full text-sm border border-ds-border">
            <thead>
              <tr className="text-left text-cream-muted bg-surface">
                <th className="p-3 font-medium">Referred orders in a month</th>
                <th className="p-3 font-medium">Your commission</th>
              </tr>
            </thead>
            <tbody className="text-cream">
              <tr className="border-t border-ds-border"><td className="p-3">0 to {PARTNER_TIERS[1].minOrders - 1}</td><td className="p-3">{DEFAULT_PARTNER_COMMISSION}%</td></tr>
              <tr className="border-t border-ds-border"><td className="p-3">{PARTNER_TIERS[1].minOrders} to {PARTNER_TIERS[0].minOrders - 1}</td><td className="p-3">{PARTNER_TIERS[1].percent}%</td></tr>
              <tr className="border-t border-ds-border"><td className="p-3">{PARTNER_TIERS[0].minOrders} or more</td><td className="p-3">{PARTNER_TIERS[0].percent}%</td></tr>
            </tbody>
          </table>
          <ul className="space-y-2 text-sm text-cream-muted list-disc pl-5">
            <li>The higher rate applies only to the sales that come after you reach the number. Tiers start over every month.</li>
            <li>Commission is a percent of the order subtotal after any discount. Shipping and tax are not included.</li>
            <li>Each commission becomes payable {COMMISSION_HOLD_DAYS} days after the order, once the return window has passed. Refunded or cancelled orders earn nothing.</li>
            <li>We pay once a month by PayPal when your payable total reaches ${MIN_PAYOUT_CENTS / 100}. PayPal fees come out of your payment.</li>
            <li>Orders you place yourself through your own link earn nothing.</li>
            <li>Want to try a product first? Ask for a free sample when you sign up. We review every request and approve it ourselves.</li>
            <li>Please say clearly that your link is an affiliate link whenever you share it.</li>
          </ul>
        </section>

        {IS_DEMO ? (
          <p className="text-sm text-cream-muted border border-ds-border p-4">Partner sign-up is switched off in this portfolio demo.</p>
        ) : (
          <JoinForm commissionPercent={DEFAULT_PARTNER_COMMISSION} commissionDays={COMMISSION_HOLD_DAYS} minPayout={MIN_PAYOUT_CENTS / 100} sampleOptions={sampleOptions} />
        )}
      </div>
    </div>
  )
}
