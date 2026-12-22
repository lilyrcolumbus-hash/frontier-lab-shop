'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Logo } from '@/components/ui/Logo'
import { LanguageSwitcher } from './LanguageSwitcher'
import { MobileMenu } from './MobileMenu'
import type { ShopMenuItem } from '@/lib/shop-categories'
import { CartDrawer } from '@/components/shop/CartDrawer'
import { useCartStore } from '@/lib/cart-store'
import { SHOW_TOP_NOTICE, DEMO_BANNER_HEIGHT } from '@/lib/site-mode'
import { cn } from '@/lib/utils'
import { PROMO_BAR_HEIGHT } from '@/components/marketing/PromoBar'
import { isPurchasePath } from '@/components/marketing/EmailPopup'

interface DropdownItem {
  label: string
  href: string
  description?: string
}

interface NavDropdownProps {
  label: string
  items: DropdownItem[]
  footer?: { label: string; href: string }
  scrolled?: boolean
}

function NavDropdown({ label, items, footer, scrolled = false }: NavDropdownProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  return (
    <div ref={ref} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        className={cn('flex items-center gap-1 text-sm font-body font-medium transition-colors py-2', scrolled ? 'text-cream-muted hover:text-amber' : 'text-white/65 hover:text-white')}
        aria-expanded={open}
      >
        {label}
        <svg
          width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
          className={cn('transition-transform duration-200', open && 'rotate-180')}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full left-0 pt-2 z-50 min-w-[260px]">
          <div className="glass-strong border border-amber/10 rounded-none shadow-card overflow-hidden animate-fade-in">
            <div className="p-2">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex flex-col px-4 py-3 rounded-none hover:bg-amber/8 transition-colors group"
                >
                  <span className="text-sm font-medium text-cream-muted group-hover:text-amber transition-colors">
                    {item.label}
                  </span>
                  {item.description && (
                    <span className="text-xs text-cream-muted/60 mt-0.5">{item.description}</span>
                  )}
                </Link>
              ))}
            </div>
            {footer && (
              <div className="border-t border-ds-border px-4 py-3">
                <Link
                  href={footer.href}
                  onClick={() => setOpen(false)}
                  className="text-sm font-medium text-amber hover:text-amber-bright transition-colors"
                >
                  {footer.label}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function Header({ shopMenu, promoBar = false }: { shopMenu: ShopMenuItem[]; promoBar?: boolean }) {
  const t = useTranslations()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { count, items, removeItem, updateQty, isOpen, openCart, closeCart } = useCartStore()
  // The cart is persisted in localStorage, which the server cannot see. Reading it during the first
  // render made the client disagree with the server HTML for any visitor with items saved (React
  // hydration errors #418/#423), so the saved cart is only shown once the page has mounted.
  const [hasMounted, setHasMounted] = useState(false)
  useEffect(() => setHasMounted(true), [])
  const cartCount = hasMounted ? count() : 0

  // When a slim notice sits above the page (the demo, or the real store while closed), The header is `fixed`, so it is moved down by the
  // banner's height and slides up to the top edge as the page scrolls the banner out of view.
  const [bannerOffset, setBannerOffset] = useState(SHOW_TOP_NOTICE ? DEMO_BANNER_HEIGHT : 0)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
      if (SHOW_TOP_NOTICE) setBannerOffset(Math.max(0, DEMO_BANNER_HEIGHT - window.scrollY))
    }
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // The fixed 10% bar (when it is on) stays at the top, so the header always sits just below it.
  const pathname = usePathname() ?? ''
  const promoOffset = promoBar && !isPurchasePath(pathname) ? PROMO_BAR_HEIGHT : 0

  const shopItems: DropdownItem[] = shopMenu.map((c) => ({ label: c.label, href: c.href, description: c.description || undefined }))

  const learnItems: DropdownItem[] = [
    { label: t('nav.learnDropdown.beginners'), href: '/learn?category=beginners' },
    { label: t('nav.learnDropdown.indoor'), href: '/learn?category=indoor' },
    { label: t('nav.learnDropdown.outdoor'), href: '/learn?category=outdoor' },
    { label: t('nav.learnDropdown.lab'), href: '/learn?category=lab' },
    { label: t('nav.learnDropdown.science'), href: '/learn?category=science' },
    { label: t('nav.learnDropdown.recipes'), href: '/learn?category=recipes' },
  ]

  const toolItems: DropdownItem[] = [
    { label: t('nav.toolsDropdown.calculator'), href: '/tools/grow-calculator' },
    { label: t('nav.toolsDropdown.journal'), href: '/tools/grow-journal' },
    { label: t('nav.toolsDropdown.finder'), href: '/tools/species-finder' },
  ]

  const navText = scrolled ? 'text-cream-muted hover:text-amber' : 'text-white/65 hover:text-white'
  const iconBtn = scrolled
    ? 'text-cream-muted hover:text-amber rounded-none hover:bg-amber/8'
    : 'text-white/55 hover:text-white rounded-none hover:bg-white/8'

  return (
    <>
      <header
        style={{ top: SHOW_TOP_NOTICE ? bannerOffset : promoOffset }}
        className={cn(
          'fixed inset-x-0 z-30 transition-[background-color,border-color,box-shadow] duration-500',
          scrolled
            ? 'bg-bg/90 backdrop-blur-xl border-b border-ds-border shadow-[0_1px_12px_rgba(0,0,0,0.06)]'
            : 'bg-gradient-to-b from-black/55 via-black/25 to-transparent'
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 lg:h-20">
            {/* Left: Logo */}
            <Logo size="sm" light={!scrolled} />

            {/* Center: Desktop Nav */}
            <nav className="hidden lg:flex items-center gap-1">
              <NavDropdown
                label={t('nav.shop')}
                items={shopItems}
                footer={{ label: t('nav.shopDropdown.bySpecies'), href: '/encyclopedia' }}
                scrolled={scrolled}
              />
              <NavDropdown label={t('nav.learn')} items={learnItems} scrolled={scrolled} />
              <Link
                href="/encyclopedia"
                className={cn('text-sm font-body font-medium transition-colors px-3 py-2', navText)}
              >
                {t('nav.encyclopedia')}
              </Link>
              <NavDropdown label={t('nav.tools')} items={toolItems} scrolled={scrolled} />
              <Link
                href="/community"
                className={cn('text-sm font-body font-medium transition-colors px-3 py-2', navText)}
              >
                {t('nav.community')}
              </Link>
              <Link
                href="/lab"
                className={cn('text-sm font-body font-medium transition-colors px-3 py-2', scrolled ? 'text-amber/80 hover:text-amber' : 'text-white/55 hover:text-white')}
              >
                {t('nav.lab')}
              </Link>
              <Link
                href="/partners"
                className={cn('text-sm font-body font-medium transition-colors px-3 py-2', scrolled ? 'text-amber/80 hover:text-amber' : 'text-white/55 hover:text-white')}
              >
                Partners
              </Link>
            </nav>

            {/* Right: Actions */}
            <div className="flex items-center gap-2">
              {/* Search */}
              <button
                className={cn('hidden lg:flex items-center justify-center w-9 h-9 transition-colors', iconBtn)}
                aria-label={t('nav.search')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
              </button>

              {/* Language */}
              <LanguageSwitcher className="hidden lg:flex" />

              {/* Account */}
              <Link
                href="/account"
                className={cn('hidden lg:flex items-center justify-center w-9 h-9 transition-colors', iconBtn)}
                aria-label={t('nav.account')}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </Link>

              {/* Cart */}
              <button
                onClick={openCart}
                className={cn('flex items-center justify-center relative w-9 h-9 transition-colors', iconBtn)}
                aria-label={`${t('nav.cart')} (${cartCount})`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-accent rounded-full text-[10px] flex items-center justify-center text-cream font-medium">
                    {cartCount}
                  </span>
                )}
              </button>

              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileOpen(true)}
                className={cn('lg:hidden flex items-center justify-center w-9 h-9 transition-colors', iconBtn)}
                aria-label={t('nav.openMenu')}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      <MobileMenu isOpen={mobileOpen} onClose={() => setMobileOpen(false)} shopMenu={shopMenu} />
      <CartDrawer
        isOpen={isOpen}
        onClose={closeCart}
        items={hasMounted ? items : []}
        onRemove={removeItem}
        onUpdateQty={updateQty}
      />
    </>
  )
}
