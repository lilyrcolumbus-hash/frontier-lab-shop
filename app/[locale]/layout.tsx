import { isStripeTestMode } from '@/lib/stripe-mode'
import { IS_DEMO, SHOW_TOP_NOTICE, DEMO_BANNER_HEIGHT } from '@/lib/site-mode'
import type { Metadata } from 'next'
import { StoreTheme } from '@/components/StoreTheme'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locales, type Locale } from '@/i18n'
import { AuthProvider } from '@/components/providers/AuthProvider'
import { ReferralCapture } from '@/components/providers/ReferralCapture'
import { EmailPopup } from '@/components/marketing/EmailPopup'
import { PromoBar } from '@/components/marketing/PromoBar'
import { Header } from '@/components/layout/Header'
import { Footer } from '@/components/layout/Footer'
import { GlowCursor } from '@/components/ui/GlowCursor'
import { PageTransition } from '@/components/ui/PageTransition'
import { SmoothScroll } from '@/components/ui/SmoothScroll'
import { RevealOnScroll } from '@/components/ui/RevealOnScroll'
import { getShopCategoryTree, shopMenuFrom } from '@/lib/shop-categories'

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string }
}): Promise<Metadata> {
  return {
    alternates: {
      languages: {
        en: '/',
        es: '/es',
      },
    },
  }
}

export default async function LocaleLayout({
  children,
  params: { locale },
}: {
  children: React.ReactNode
  params: { locale: string }
}) {
  if (!locales.includes(locale as Locale)) notFound()

  setRequestLocale(locale)
  const messages = await getMessages()
  const testPayments = isStripeTestMode()
  // The fixed 10% bar: on unless admin > Content sets promoBar.show to "off". Not shown above the
  // demo / store-closed notice, which already takes the top line.
  const tPromo = await getTranslations('promoBar')
  const promoBarOn = !SHOW_TOP_NOTICE && tPromo('show').trim().toLowerCase() !== 'off'
  const es = locale === 'es'
  // The shop menu comes from the categories managed in /admin/categories.
  const shopMenu = shopMenuFrom(await getShopCategoryTree(), es ? 'es' : 'en')
  // The notice text: demo wording on the demo site, "opening soon" on the real store while it is closed.
  const noticeShort = IS_DEMO
    ? testPayments
      ? es ? 'Demo · pagos de prueba' : 'Demo · test payments'
      : es ? 'Demo · pago desactivado' : 'Demo · checkout disabled'
    : es ? 'Próximamente · pedidos aún cerrados' : 'Opening soon · orders not open yet'
  const noticeLong = IS_DEMO
    ? testPayments
      ? es
        ? 'Proyecto de portafolio — pagos de PRUEBA, no se cobra nada · tarjeta 4242 4242 4242 4242'
        : 'Portfolio demo project — TEST payments, nothing is charged · test card 4242 4242 4242 4242'
      : es
        ? 'Proyecto de portafolio — el pago está desactivado, no se procesan pedidos reales'
        : 'Portfolio demo project — checkout is disabled, no real orders are processed'
    : es
      ? 'Próximamente — la tienda aún no acepta pedidos'
      : 'Opening soon — the store is not taking orders yet'

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <StoreTheme />
      <ReferralCapture />
      <EmailPopup />
      <AuthProvider>
        <SmoothScroll>
          <GlowCursor />
          <PageTransition />
          <RevealOnScroll />
          <div className="flex flex-col min-h-screen">
            {SHOW_TOP_NOTICE && (
              // One slim line in the site's paper, ink and gold style. Its height is fixed because the header
              // is `fixed` and sits just below it (see Header.tsx), so the two can never overlap.
              <div
                style={{ height: DEMO_BANNER_HEIGHT }}
                className="relative z-20 flex items-center justify-center gap-2 border-b border-ds-border bg-surface px-4 font-mono text-[10px] md:text-[11px] uppercase tracking-[0.18em] text-cream-muted"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-amber" />
                <span className="truncate">
                  <span className="md:hidden">{noticeShort}</span>
                  <span className="hidden md:inline">{noticeLong}</span>
                </span>
              </div>
            )}
            {promoBarOn && <PromoBar text={tPromo('text')} cta={tPromo('cta')} />}
            <Header shopMenu={shopMenu} promoBar={promoBarOn} />
            <main className="flex-1">{children}</main>
            <Footer shopMenu={shopMenu} />
          </div>
        </SmoothScroll>
      </AuthProvider>
    </NextIntlClientProvider>
  )
}
