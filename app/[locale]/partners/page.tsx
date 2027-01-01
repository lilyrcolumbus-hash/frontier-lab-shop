import { setRequestLocale } from 'next-intl/server'
import { prisma } from '@/lib/prisma'
import { JoinForm } from '@/components/partners/JoinForm'
import { DEFAULT_PARTNER_COMMISSION, COMMISSION_HOLD_DAYS, PARTNER_TIERS } from '@/lib/partners'
import { IS_DEMO } from '@/lib/site-mode'
import { REF_LINK_DAYS } from '@/lib/ref-code'
import { MIN_SALES, MIN_SALES_EXTRA_MONTHS, MIN_SALES_FIRST_MONTHS, MIN_SALES_WINDOW_MONTHS } from '@/lib/partner-minimum'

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

  const [topTier, midTier] = PARTNER_TIERS
  const tiers = [
    { range: `0 to ${midTier.minOrders - 1} orders`, percent: DEFAULT_PARTNER_COMMISSION, note: 'Where everyone starts' },
    { range: `${midTier.minOrders} to ${topTier.minOrders - 1} orders`, percent: midTier.percent, note: 'Your rate goes up' },
    { range: `${topTier.minOrders}+ orders`, percent: topTier.percent, note: 'Top rate' },
  ]
  const steps = [
    { title: 'Apply below', text: 'Add your profile link and PayPal email. It takes two minutes.' },
    { title: 'Get your link', text: 'We review every application within 1 to 2 business days. If you are approved, your personal link and private dashboard arrive by email. One link works for every product in the shop.' },
    { title: 'Get paid', text: `Each commission becomes payable ${COMMISSION_HOLD_DAYS} days after the order. We pay monthly by PayPal.` },
  ]
  const goodToKnow = [
    ...(REF_LINK_DAYS ? [`Your link counts for ${REF_LINK_DAYS} days after someone clicks it. If they buy within that time, the sale is yours.`] : []),
    'Commission is a percent of the order subtotal after any discount. Shipping and tax are not included.',
    'Refunded or cancelled orders earn nothing, and neither do orders you place yourself.',
    'PayPal fees come out of your payment.',
    'Please say clearly that your link is an affiliate link whenever you share it.',
  ]
  // Program terms agreed with the owners (Jan 2027). Text only: nothing here changes how the program runs.
  const programTerms = [
    {
      title: 'How long it lasts',
      text: 'There is no fixed end date. Your partnership continues until you or Frontier Lab ends it.',
    },
    {
      title: `Your first ${MIN_SALES_FIRST_MONTHS} months`,
      text: `There is no sales minimum during your first ${MIN_SALES_FIRST_MONTHS} months after approval.`,
    },
    {
      title: 'Staying active',
      text: `After your first ${MIN_SALES_FIRST_MONTHS} months, we ask for at least ${MIN_SALES} referred orders every ${MIN_SALES_WINDOW_MONTHS} months. If you miss it, we will let you know by email and give you ${MIN_SALES_EXTRA_MONTHS === 1 ? 'one more month' : `${MIN_SALES_EXTRA_MONTHS} more months`} before your link is turned off.`,
    },
    {
      title: 'Commission rates',
      text: `${DEFAULT_PARTNER_COMMISSION}% for 0 to ${midTier.minOrders - 1} referred orders in a month, ${midTier.percent}% for ${midTier.minOrders} to ${topTier.minOrders - 1}, and ${topTier.percent}% for ${topTier.minOrders} or more.`,
    },
    ...(REF_LINK_DAYS
      ? [{ title: 'Link window', text: `A sale counts as yours when the customer buys within ${REF_LINK_DAYS} days of clicking your link.` }]
      : []),
    {
      title: 'Payment',
      text: `Each commission becomes payable ${COMMISSION_HOLD_DAYS} days after the order. We pay once a month by PayPal.`,
    },
    {
      title: 'Changes and ending',
      text: "Frontier Lab may change commission rates or end the agreement with 30 days' notice. Frontier Lab may also close an account for misuse.",
    },
  ]

  return (
    <div className="pt-20 min-h-screen">
      <div className="border-b border-ds-border bg-surface py-16 sm:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <span className="inline-block font-mono text-[10px] uppercase tracking-[0.25em] px-3 py-1 border border-amber/30 text-amber mb-5">
            Partner Program
          </span>
          <h1 className="font-heading font-medium text-4xl sm:text-5xl tracking-tight text-cream">
            Earn <span className="text-amber">{DEFAULT_PARTNER_COMMISSION}%</span> on every sale you bring
          </h1>
          <p className="mt-4 max-w-xl text-lg text-cream-muted leading-relaxed">
            Love mycology and talking about it? Apply in two minutes and hear back within 1 to 2 business days. Sell more and your rate grows
            to {topTier.percent}%.
          </p>
          <a href="#join" className="inline-block mt-7 bg-amber text-bg px-6 py-3 text-sm font-semibold tracking-wide hover:bg-amber-bright transition-colors">
            Apply to become a partner
          </a>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-16">
        <section data-scroll="rise">
          <h2 className="font-heading font-medium text-2xl tracking-tight text-cream mb-6">How it works</h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="border border-ds-border p-5">
                <span className="font-mono text-3xl text-amber">{index + 1}</span>
                <p className="mt-3 font-semibold text-cream">{step.title}</p>
                <p className="mt-1 text-sm text-cream-muted leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section data-scroll="rise">
          <h2 className="font-heading font-medium text-2xl tracking-tight text-cream">The more you sell, the more you earn</h2>
          <p className="mt-2 text-sm text-cream-muted">
            Counted in referred orders each month. A higher rate applies to the sales after you reach the number, and tiers start over every month.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {tiers.map((tier, index) => (
              <div key={tier.range} className={`p-5 border ${index === 0 ? 'border-amber bg-amber/10' : 'border-ds-border'}`}>
                <p className="font-heading font-medium text-4xl text-amber">{tier.percent}%</p>
                <p className="mt-2 font-semibold text-cream">{tier.range}</p>
                <p className="mt-1 text-xs font-mono uppercase tracking-[0.15em] text-cream-muted">{tier.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section data-scroll="rise" className="border border-ds-border bg-surface p-6">
          <h2 className="font-semibold text-cream">Want to try a product first?</h2>
          <p className="mt-1 text-sm text-cream-muted leading-relaxed">
            Ask for a free sample when you apply. We review every request and approve it ourselves.
          </p>
        </section>

        <section data-scroll="rise">
          <h2 className="font-heading font-medium text-2xl tracking-tight text-cream mb-4">Good to know</h2>
          <ul className="space-y-2 text-sm text-cream-muted list-disc pl-5">
            {goodToKnow.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section data-scroll="rise" id="terms" className="scroll-mt-28">
          <h2 className="font-heading font-medium text-2xl tracking-tight text-cream">Program terms</h2>
          <p className="mt-2 text-sm text-cream-muted">The rules of the program in plain words, so you know what to expect before you apply.</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            {programTerms.map((term, index) => (
              <div key={term.title} className="border border-ds-border p-5">
                <dt className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-amber">{String(index + 1).padStart(2, '0')}</span>
                  <span className="font-semibold text-cream">{term.title}</span>
                </dt>
                <dd className="mt-2 text-sm text-cream-muted leading-relaxed">{term.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section data-scroll="rise" id="join" className="scroll-mt-28">
          <h2 className="font-heading font-medium text-2xl tracking-tight text-cream">Apply to join</h2>
          <p className="mt-2 mb-6 text-sm text-cream-muted">Nothing is charged and there is nothing to install.</p>
          {IS_DEMO ? (
            <p className="text-sm text-cream-muted border border-ds-border p-4">Partner sign-up is switched off in this portfolio demo.</p>
          ) : (
            <JoinForm commissionPercent={DEFAULT_PARTNER_COMMISSION} tierPercents={[midTier.percent, topTier.percent]} commissionDays={COMMISSION_HOLD_DAYS} sampleOptions={sampleOptions} />
          )}
        </section>
      </div>
    </div>
  )
}
