import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Logo } from '@/components/ui/Logo'
import { LanguageSwitcher } from './LanguageSwitcher'
import type { ShopMenuItem } from '@/lib/shop-categories'

export function Footer({ shopMenu }: { shopMenu: ShopMenuItem[] }) {
  const t = useTranslations()

  return (
    <footer style={{ backgroundColor: '#0A1A0F' }} className="border-t border-ds-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10">
          {/* Col 1 — Brand */}
          <div className="lg:col-span-1">
            <Logo size="sm" tagline={t('footer.tagline')} light />
          </div>

          {/* Col 2 — Shop */}
          <FooterCol title={t('footer.shop.title')}>
            {shopMenu.map((c) => <FooterLink key={c.slug} href={c.href}>{c.label}</FooterLink>)}
          </FooterCol>

          {/* Col 3 — Learn */}
          <FooterCol title={t('footer.learn.title')}>
            <FooterLink href="/learn?category=beginners">{t('footer.learn.beginners')}</FooterLink>
            <FooterLink href="/learn?category=indoor">{t('footer.learn.indoor')}</FooterLink>
            <FooterLink href="/learn?category=outdoor">{t('footer.learn.outdoor')}</FooterLink>
            <FooterLink href="/learn?category=lab">{t('footer.learn.lab')}</FooterLink>
            <FooterLink href="/learn?category=science">{t('footer.learn.science')}</FooterLink>
          </FooterCol>

          {/* Col 4 — Company */}
          <FooterCol title={t('footer.company.title')}>
            <FooterLink href="/about">{t('footer.company.about')}</FooterLink>
            <FooterLink href="/careers">{t('footer.company.careers')}</FooterLink>
            <FooterLink href="/press">{t('footer.company.press')}</FooterLink>
            <FooterLink href="/affiliates">{t('footer.company.affiliates')}</FooterLink>
          </FooterCol>

          {/* Col 5 — Support */}
          <FooterCol title={t('footer.support.title')}>
            <FooterLink href="/faq">{t('footer.support.faq')}</FooterLink>
            <FooterLink href="/shipping">{t('footer.support.shipping')}</FooterLink>
            <FooterLink href="/returns">{t('footer.support.returns')}</FooterLink>
            <FooterLink href="/track">{t('footer.support.track')}</FooterLink>
            <FooterLink href="/contact">{t('footer.support.contact')}</FooterLink>
          </FooterCol>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-ds-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-cream-muted">{t('footer.copyright')}</p>
          <div className="flex items-center gap-4">
            <FooterLink href="/privacy">{t('footer.privacy')}</FooterLink>
            <FooterLink href="/terms">{t('footer.terms')}</FooterLink>
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-body font-semibold text-cream uppercase tracking-wider mb-4">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="block text-sm text-cream-muted hover:text-cream transition-colors">
      {children}
    </Link>
  )
}
