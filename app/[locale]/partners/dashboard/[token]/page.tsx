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
  const saleStatus = (o: { status: string; commissionPaid: boolean; createdAt: Date }, closed: boolean) =>
    closed ? o.status.charAt(0).toUpperCase() + o.status.slice(1) : o.commissionPaid ? 'Paid' : o.createdAt <= cutoff ? 'Ready' : 'Maturing'

  const stat = (label: string, value: string) => (
    <div className="border border-ds-border bg-surface p-4">
      <p className="text-xs uppercase tracking-widest text-cream-muted">{label}</p>
      <p className="mt-1 font-heading text-2xl text-cream">{value}</p>
    </div>
  )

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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {stat('Sales', String(valid.length))}
          {stat('Earned', formatPrice(earned))}
          {stat('Paid', formatPrice(paid))}
          {stat('Ready to pay', formatPrice(ready))}
        </div>
        <p className="text-xs text-cream-muted -mt-6">
          {maturing > 0 ? `${formatPrice(maturing)} is still maturing. ` : ''}A commission becomes payable {COMMISSION_HOLD_DAYS} days after the order
          (our return window). We pay once a month by PayPal.
        </p>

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
                        <span className="text-sm text-cream">{o.createdAt.toISOString().slice(0, 10)}</span>
                        <span className="text-xs uppercase tracking-widest text-cream-muted">{saleStatus(o, closed)}</span>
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
                        <td className="py-2 pr-4 whitespace-nowrap">{o.createdAt.toISOString().slice(0, 10)}</td>
                        <td className="py-2 pr-4 font-mono">{o.id.slice(-8)}</td>
                        <td className="py-2 pr-4">{formatPrice(o.subtotal)}</td>
                        <td className="py-2 pr-4 text-cream">{closed ? '—' : formatPrice(o.commissionAmount ?? 0)}</td>
                        <td className="py-2">{saleStatus(o, closed)}</td>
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
