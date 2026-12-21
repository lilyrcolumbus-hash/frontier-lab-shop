'use client'

import { useEffect } from 'react'

/**
 * Apple-style scroll motion for the whole store. Mounted once in the locale layout.
 *
 * Two kinds of motion, both plain JS + CSS (no animation library on scroll):
 *
 * 1. Scroll-linked (data-scroll): the element moves WITH the scroll, frame by frame, like on
 *    apple.com. Scroll down and it comes in; scroll back up and it goes back. Each element gets
 *    a CSS variable --p (0 → 1) for how far it has come into view, and globals.css turns that
 *    into motion:
 *      rise      cards and blocks rise, grow and brighten into place (columns follow in a wave)
 *      zoom      a photo settles from a close-up to its normal size
 *      words     a headline's words come up one after another (see ScrollText)
 *      expand    a video/photo opens from an inset frame to full width
 *      parallax  a background drifts slower than the page
 *      leave     the hero's words drift up and fade as you scroll away
 *      leave-zoom the hero's video slowly pushes in as you scroll away
 *
 * 2. One-time reveal (data-reveal): fades and rises in once, for smaller text blocks.
 *
 * Nothing is hidden or moved for visitors who ask their device for less motion, or before
 * this runs, so content is never lost. Touch scrolling is direct (follows the finger);
 * on computers the existing smooth scroll (Lenis) gives the soft glide.
 */
const STAGGER_MS = 90
const MAX_STAGGER_MS = 450

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n)

function progress(el: HTMLElement, r: DOMRect, vh: number, vw: number): number {
  switch (el.dataset.scroll) {
    case 'leave':
    case 'leave-zoom': {
      // 0 while on screen, 1 once it has mostly scrolled off the top. Measured from the
      // element's section so the hero's text and its video move together.
      const box = el.closest('section')?.getBoundingClientRect() ?? r
      return clamp01(-box.top / (box.height * 0.75))
    }
    case 'parallax':
      return clamp01((vh - r.top) / (vh + r.height))
    case 'expand':
      return clamp01((vh - r.top) / (vh * 0.8))
    case 'zoom':
      return clamp01((vh - r.top) / (vh * 0.9))
    case 'words':
      return clamp01((vh - r.top) / (vh * 0.5))
    default:
      // rise: done when its top is about a third up the screen; columns to the right trail a
      // little, so a row of cards comes in as a wave.
      return clamp01((vh - r.top) / (vh * 0.32) - (r.left / vw) * 0.45)
  }
}

export function RevealOnScroll() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const root = document.documentElement

    // ── Scroll-linked ──
    const linked = new WeakSet<Element>()
    const near = new Set<HTMLElement>()
    let frame = 0

    const update = (els: Iterable<HTMLElement>) => {
      const vh = window.innerHeight
      const vw = window.innerWidth
      const list = Array.from(els)
      // All reads first, then all writes, so the browser lays out once per frame.
      const values = list.map((el) => progress(el, el.getBoundingClientRect(), vh, vw))
      list.forEach((el, i) => el.style.setProperty('--p', values[i].toFixed(4)))
    }
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        update(near)
      })
    }

    const nearIo = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement
          if (e.isIntersecting) near.add(el)
          else {
            near.delete(el)
            update([el]) // leave it settled at 0 or 1, not half-way
          }
        }
        schedule()
      },
      { rootMargin: '30% 0px 30% 0px' },
    )

    const link = (el: HTMLElement) => {
      if (linked.has(el)) return
      linked.add(el)
      update([el])
      nearIo.observe(el)
    }

    // ── One-time reveal ──
    const seen = new WeakSet<Element>()
    const finish = (el: HTMLElement) => {
      el.classList.remove('is-revealing')
      el.style.removeProperty('--reveal-delay')
    }
    const revealIo = new IntersectionObserver(
      (entries) => {
        const showing = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          .sort((a, b) => {
            const ra = a.getBoundingClientRect()
            const rb = b.getBoundingClientRect()
            return Math.abs(ra.top - rb.top) > 8 ? ra.top - rb.top : ra.left - rb.left
          })
        showing.forEach((el, i) => {
          revealIo.unobserve(el)
          el.style.setProperty('--reveal-delay', `${Math.min(i * STAGGER_MS, MAX_STAGGER_MS)}ms`)
          el.classList.add('is-revealing')
          requestAnimationFrame(() => el.classList.add('is-revealed'))
          window.setTimeout(() => finish(el), 1600 + MAX_STAGGER_MS)
        })
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.05 },
    )
    const reveal = (el: HTMLElement, firstLoad: boolean) => {
      if (seen.has(el)) return
      seen.add(el)
      if (firstLoad) {
        const r = el.getBoundingClientRect()
        if (r.top < window.innerHeight && r.bottom > 0) {
          el.classList.add('is-revealed')
          return
        }
      }
      revealIo.observe(el)
    }

    const scan = (node: ParentNode | Element, firstLoad: boolean) => {
      if (node instanceof HTMLElement) {
        if (node.hasAttribute('data-scroll')) link(node)
        if (node.hasAttribute('data-reveal')) reveal(node, firstLoad)
      }
      node.querySelectorAll<HTMLElement>('[data-scroll]').forEach(link)
      node.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => reveal(el, firstLoad))
    }

    scan(document, true)
    root.classList.add('reveal-on')

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) scan(node, false)
        })
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })

    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      nearIo.disconnect()
      revealIo.disconnect()
      mo.disconnect()
      root.classList.remove('reveal-on')
    }
  }, [])

  return null
}
