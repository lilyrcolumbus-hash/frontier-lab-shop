'use client'

import { useEffect } from 'react'

/**
 * Apple-style scroll reveal for the whole store. Mounted once in the locale layout.
 *
 * Any element with a `data-reveal` attribute ("" | "fade" | "zoom") starts hidden and fades/rises
 * in the first time it enters the screen. Elements that come into view together are staggered a
 * little, so a row of product cards flows in one after another.
 *
 * - Plain IntersectionObserver + CSS (see globals.css): no animation library work on scroll,
 *   so it stays smooth on phones.
 * - Nothing is hidden until this runs, and nothing is hidden for visitors who ask for reduced
 *   motion, so content is never lost.
 * - What is already on screen at first load shows at once (no flash); content added later
 *   (another page, a new filter) animates in.
 */
const STAGGER_MS = 90
const MAX_STAGGER_MS = 450

export function RevealOnScroll() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const root = document.documentElement
    const seen = new WeakSet<Element>()

    const finish = (el: HTMLElement) => {
      el.classList.remove('is-revealing')
      el.style.removeProperty('--reveal-delay')
    }

    const io = new IntersectionObserver(
      (entries) => {
        const showing = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          // Top to bottom, then left to right, so the stagger reads naturally.
          .sort((a, b) => {
            const ra = a.getBoundingClientRect()
            const rb = b.getBoundingClientRect()
            return Math.abs(ra.top - rb.top) > 8 ? ra.top - rb.top : ra.left - rb.left
          })
        showing.forEach((el, i) => {
          io.unobserve(el)
          el.style.setProperty('--reveal-delay', `${Math.min(i * STAGGER_MS, MAX_STAGGER_MS)}ms`)
          el.classList.add('is-revealing')
          // Next frame, so the browser paints the hidden state before it moves.
          requestAnimationFrame(() => el.classList.add('is-revealed'))
          window.setTimeout(() => finish(el), 1600 + MAX_STAGGER_MS)
        })
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.05 },
    )

    const watch = (el: Element, firstLoad: boolean) => {
      if (seen.has(el)) return
      seen.add(el)
      if (firstLoad) {
        const r = el.getBoundingClientRect()
        // Already on screen when the page first appears: show it as it is.
        if (r.top < window.innerHeight && r.bottom > 0) {
          el.classList.add('is-revealed')
          return
        }
      }
      io.observe(el)
    }

    document.querySelectorAll('[data-reveal]').forEach((el) => watch(el, true))
    root.classList.add('reveal-on')

    // New page content (client navigation, shop filters, loaded lists).
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return
          if (node.hasAttribute('data-reveal')) watch(node, false)
          node.querySelectorAll('[data-reveal]').forEach((el) => watch(el, false))
        })
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })

    return () => {
      io.disconnect()
      mo.disconnect()
      root.classList.remove('reveal-on')
    }
  }, [])

  return null
}
