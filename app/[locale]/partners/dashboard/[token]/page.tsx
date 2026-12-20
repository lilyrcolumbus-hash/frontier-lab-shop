import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'
import { prisma } from '@/lib/prisma'
import { formatPrice } from '@/lib/utils'
import { partnerLinks, payableCutoff, COMMISSION_HOLD_DAYS } from '@/lib/partners'
import { CopyLinkBox } from '@/components/partners/LinkBuilder'

// Private page: the secret token in the address is the only credential, and nothing here may be
// indexed. It shows this partner's own sales only — amounts and dates, never customer details.
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Partner dashboard', robots: { index: false, follow: false } }

export default async function PartnerDashboardPage({ params }: { params: { locale: string; token: string } }) {
  setRequestLocale(params.locale)

  const partner = await prisma.partner.findUnique({ where: { accessToken: params.token } })
  if (!partner) notFound()

  const orders = await prisma.order.findMany({
    where: { partnerId: partner.id },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: { id: true, createdAt: true, subtotal: true, status: true, commissionAmount: true, commissionPaid: true },
  })
  const valid = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status))
  const earned = valid.reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
  const paid = valid.filter((o) => o.commissionPaid).reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
  const cutoff = payableCutoff()
  const ready = valid.filter((o) => !o.commissionPaid && o.createdAt <= cutoff).reduce((sum, o) => sum + (o.commissionAmount ?? 0), 0)
  const maturing = earned - paid - ready
  const links = partnerLinks(partner.code)
  const DAY = 24 * 60 * 60 * 1000
  const fmtDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })
  type Row = { status: string; commissionPaid: boolean; createdAt: Date }
  const saleStatus = (o: Row, closed: boolean) =>
    closed ? o.status.charAt(0).toUpperCase() + o.status.slice(1) : o.commissionPaid ? 'Paid' : o.createdAt <= cutoff ? 'Ready' : 'Maturing'
  const payableOn = (o: Row) => new Date(o.createdAt.getTime() + COMMISSION_HOLD_DAYS * DAY)

  // Soft status colors that sit on the shop's paper/gold palette: gold for waiting, moss green for
  // ready, plain grey for paid, brick only for closed orders.
  const chipClass: Record<string, string> = {
    Maturing: 'bg-accent-dim text-accent border-accent/30',
    Ready: 'bg-success/10 text-success border-success/30',
    Paid: 'bg-cream/5 text-cream-muted border-ds-border',
  }
  const chip = (label: string) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-widest ${
        chipClass[label] ?? 'bg-error/10 text-error border-error/30'
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {label === 'Ready' ? 'Ready to pay' : label}
    </span>
  )

  const tile = (label: string, value: string, note: string, tone: string) => (
    <div className={`border border-ds-border bg-surface p-4 border-l-4 ${tone}`}>
      <p className="text-[11px] uppercase tracking-widest text-cream-muted">{label}</p>
      <p className="mt-1 font-heading text-2xl text-cream">{value}</p>
      <p className="mt-1 text-xs text-cream-muted">{note}</p>
    </div>
  )

  const steps = [
    { n: '1', title: 'Maturing', text: `We wait ${COMMISSION_HOLD_DAYS} days, our return window.`, dot: 'bg-accent' },
    { n: '2', title: 'Ready to pay', text: 'The commission is yours.', dot: 'bg-success' },
    { n: '3', title: 'Paid', text: 'We pay once a month by PayPal.', dot: 'bg-cream-muted' },
  ]

  return (
    <div className="pt-20 min-h-screen">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div>
          <h1 className="font-heading font-medium text-3xl tracking-tight text-cream">Hi {partner.name}</h1>
          <p className="mt-2 text-cream-muted text-sm">
            You earn {partner.commissionPercent}% of the order subtotal on every sale through your link. Keep this page address private.
            {!partner.active && ' Your link is currently switched off.'}
          </p>
        </div>

        {/* The number partners care about most comes first and biggest. */}
        <div className="border border-ds-border bg-surface p-5 sm:p-6 border-t-4 border-t-success">
          <p className="text-[11px] uppercase tracking-widest text-cream-muted">Ready to pay</p>
          <p className="mt-1 font-heading text-4xl sm:text-5xl tracking-tight text-cream">{formatPrice(ready)}</p>
          <p className="mt-2 text-sm text-cream-muted">
            {ready > 0 ? 'This goes out with our next monthly PayPal payment.' : 'Nothing is ready yet. Sales become ready to pay after the return window.'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 -mt-6">
          {tile('Maturing', formatPrice(maturing), `Waiting ${COMMISSION_HOLD_DAYS} days`, 'border-l-accent')}
          {tile('Paid', formatPrice(paid), 'Already sent to you', 'border-l-cream-muted')}
          {tile('Earned', formatPrice(earned), 'All time', 'border-l-ds-border')}
          {tile('Sales', String(valid.length), 'Through your link', 'border-l-ds-border')}
        </div>

        <div>
          <h2 className="font-heading font-medium text-xl text-cream mb-3">How you get paid</h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {steps.map((st) => (
              <li key={st.n} className="flex gap-3 border border-ds-border bg-surface p-4">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${st.dot}`} aria-hidden />
                <div>
                  <p className="text-sm font-medium text-cream">
                    {st.n}. {st.title}
                  </p>
                  <p className="mt-0.5 text-xs text-cream-muted">{st.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <h2 className="font-heading font-medium text-xl text-cream mb-2">Your link</h2>
          <CopyLinkBox link={links.home} />
          <p className="text-xs text-cream-muted mt-2">This one link works for every product. Whatever your visitors buy in our shop counts for you.</p>
        </div>

        <div>
          <h2 className="font-heading font-medium text-xl text-cream mb-3">Your sales</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-cream-muted">No sales yet. Share your link to get started.</p>
          ) : (
            <>
              {/* Phones: one small card per sale, so nothing is squeezed. */}
              <ul className="sm:hidden space-y-3">
                {orders.map((o) => {
                  const closed = ['cancelled', 'refunded'].includes(o.status)
                  return (
                    <li key={o.id} className="border border-ds-border bg-surface p-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm text-cream">{fmtDate(o.createdAt)}</span>
                        {chip(saleStatus(o, closed))}
                      </div>
                      <p className="mt-1 text-xs text-cream-muted">
                        Order <span className="font-mono">{o.id.slice(-8)}</span>
                      </p>
                      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <dt className="text-xs uppercase tracking-widest text-cream-muted">Subtotal</dt>
                          <dd className="mt-0.5 text-cream-muted">{formatPrice(o.subtotal)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-widest text-cream-muted">Commission</dt>
                          <dd className="mt-0.5 text-cream">{closed ? '—' : formatPrice(o.commissionAmount ?? 0)}</dd>
                        </div>
                      </dl>
                      {saleStatus(o, closed) === 'Maturing' && (
                        <p className="mt-3 border-t border-ds-border pt-2 text-xs text-accent">Ready to pay on {fmtDate(payableOn(o))}</p>
                      )}
                    </li>
                  )
                })}
              </ul>

              {/* Tablets and computers: the table. */}
              <table className="hidden sm:table w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-widest text-cream-muted border-b border-ds-border">
                    <th className="py-2 pr-4 font-normal">Date</th>
                    <th className="py-2 pr-4 font-normal">Order</th>
                    <th className="py-2 pr-4 font-normal">Subtotal</th>
                    <th className="py-2 pr-4 font-normal">Commission</th>
                    <th className="py-2 font-normal">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => {
                    const closed = ['cancelled', 'refunded'].includes(o.status)
                    return (
                      <tr key={o.id} className="border-b border-ds-border text-cream-muted">
                        <td className="py-3 pr-4 whitespace-nowrap">{fmtDate(o.createdAt)}</td>
                        <td className="py-3 pr-4 font-mono">{o.id.slice(-8)}</td>
                        <td className="py-3 pr-4">{formatPrice(o.subtotal)}</td>
                        <td className="py-3 pr-4 text-cream">{closed ? '—' : formatPrice(o.commissionAmount ?? 0)}</td>
                        <td className="py-3">
                          {chip(saleStatus(o, closed))}
                          {saleStatus(o, closed) === 'Maturing' && (
                            <p className="mt-1 text-xs text-accent whitespace-nowrap">On {fmtDate(payableOn(o))}</p>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
