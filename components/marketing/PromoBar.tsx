'use client'

import { usePathname } from 'next/navigation'
import { OPEN_EMAIL_POPUP_EVENT, isPurchasePath } from './EmailPopup'

/** Height in px of the fixed 10% bar. The header sits just below it (see Header.tsx). */
export const PROMO_BAR_HEIGHT = 32

/**
 * A slim bar fixed at the top of every page, offering the 10% first-order code. Clicking it opens
 * the email pop-up, so a visitor who closed the pop-up can still get a code later. Its words come
 * from admin > Content (promoBar.text, promoBar.cta); setting promoBar.show to "off" hides it.
 */
export function PromoBar({ text, cta }: { text: string; cta: string }) {
  const pathname = usePathname() ?? ''
  if (isPurchasePath(pathname)) return null

  return (
    <>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_EMAIL_POPUP_EVENT))}
        style={{ height: PROMO_BAR_HEIGHT }}
        className="fixed inset-x-0 top-0 z-40 flex w-full items-center justify-center gap-2 border-b border-amber/30 bg-amber px-4 font-mono text-[10px] md:text-[11px] uppercase tracking-[0.18em] text-black hover:brightness-95 transition"
      >
        <span className="truncate">{text}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0 underline underline-offset-2">{cta}</span>
      </button>
      {/* Keeps the page content from sliding under the fixed bar. */}
      <div aria-hidden="true" style={{ height: PROMO_BAR_HEIGHT }} />
    </>
  )
}
