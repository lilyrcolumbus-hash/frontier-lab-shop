'use client'

import { useEffect } from 'react'

/**
 * Apple-style scroll motion for the whole store. Mounted once in the locale layout.
 *
 * Everything moves WITH the scroll, frame by frame: scroll down and text, photos and cards come
 * up out of the page into place; scroll back and they sink away again.
 *
 * The motion is written straight into each element's style from JS (transform / opacity /
 * clip-path). No CSS calc() tricks, so it behaves the same on iPhone Safari, the Claude app's
 * browser, Android and every computer browser.
 *
 * Kinds (data-scroll="..."):
 *   rise        comes up from below, grows from 86% and fades in (default for text and images)
 *   zoom        a photo settles from a close-up to its normal size
 *   words       a headline's words come up one after another (see ScrollText)
 *   expand      a video/photo opens from an inset frame to full width
 *   parallax    a background drifts slower than the page
 *   leave       hero words drift up and fade as you scroll away
 *   leave-zoom  hero video slowly pushes in as you scroll away
 *
 * Besides elements marked by hand, headings, paragraphs, images, buttons and list items inside
 * <main> are marked "rise" automatically, so every page fills in as you scroll. What is on the
 * first screen when a page opens is left still, so the page never opens half-hidden.
 *
 * Visitors whose phone or computer asks for less motion still see things fade in gently, with no
 * movement.
 */

const AUTO_SELECTOR =
  'main h1, main h2, main h3, main h4, main p, main img, main video, main button, main li, main figure, main blockquote, main table, main form, main [role="tabpanel"]'

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n)
const smooth = (t: number) => t * t * (3 - 2 * t)

function progress(el: HTMLElement, r: DOMRect, vh: number, vw: number): number {
  switch (el.dataset.scroll) {
    case 'leave':
    case 'leave-zoom': {
      const box = el.closest('section')?.getBoundingClientRect() ?? r
      return clamp01(-box.top / (box.height * 0.7))
    }
    case 'parallax':
      return clamp01((vh - r.top) / (vh + r.height))
    case 'expand':
      return clamp01((vh - r.top) / (vh * 0.85))
    case 'zoom':
      return clamp01((vh - r.top) / (vh * 0.9))
    case 'words':
      return clamp01((vh - r.top) / (vh * 0.55))
    default:
      // rise: starts as the top edge enters the screen and lands when it is a bit past the
      // middle. Columns to the right trail a little, so a row comes in as a wave.
      return clamp01((vh - r.top) / (vh * 0.5) - (r.left / vw) * 0.4)
  }
}

function paint(el: HTMLElement, p: number, reduced: boolean) {
  const t = smooth(p)
  const kind = el.dataset.scroll
  const s = el.style
  // Fully in place: drop the inline motion so the element is plain again (frees phone memory
  // and keeps hover effects and sharp text exactly as before).
  if (t >= 1 && kind !== 'leave' && kind !== 'leave-zoom' && kind !== 'parallax') {
    if (kind === 'words') {
      el.querySelectorAll<HTMLElement>('.rw').forEach((w) => {
        w.style.opacity = ''
        w.style.transform = ''
      })
    } else {
      s.opacity = ''
      s.transform = ''
      s.clipPath = ''
      s.removeProperty('-webkit-clip-path')
    }
    return
  }
  if (kind === 'words') {
    el.querySelectorAll<HTMLElement>('.rw').forEach((w) => {
      const start = parseFloat(w.dataset.s || '0')
      const k = smooth(clamp01((p - start) * 3))
      w.style.opacity = (0.06 + 0.94 * k).toFixed(3)
      w.style.transform = reduced ? '' : `translate3d(0, ${((1 - k) * 0.7).toFixed(3)}em, 0)`
    })
    return
  }
  if (kind === 'leave') {
    s.opacity = (1 - 0.95 * t).toFixed(3)
    s.transform = reduced ? '' : `translate3d(0, ${(-80 * t).toFixed(1)}px, 0) scale(${(1 - 0.06 * t).toFixed(4)})`
    return
  }
  if (reduced) {
    // Less motion: fade only, nothing moves or zooms.
    if (kind === 'rise' || !kind) s.opacity = t.toFixed(3)
    return
  }
  switch (kind) {
    case 'zoom':
      s.transform = `scale(${(1.3 - 0.3 * t).toFixed(4)})`
      break
    case 'leave-zoom':
      s.transform = `scale(${(1 + 0.2 * t).toFixed(4)})`
      break
    case 'parallax':
      s.transform = `translate3d(0, ${((0.5 - p) * 140).toFixed(1)}px, 0)`
      break
    case 'expand': {
      const clip = `inset(${((1 - t) * 10).toFixed(2)}% ${((1 - t) * 14).toFixed(2)}%)`
      s.clipPath = clip
      s.setProperty('-webkit-clip-path', clip)
      break
    }
    default:
      s.opacity = t.toFixed(3)
      s.transform = `translate3d(0, ${((1 - t) * 120).toFixed(1)}px, 0) scale(${(0.86 + 0.14 * t).toFixed(4)})`
      s.transformOrigin = '50% 100%'
  }
}

export function RevealOnScroll() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const root = document.documentElement

    const linked = new WeakSet<Element>()
    const near = new Set<HTMLElement>()
    let frame = 0

    const update = (els: Iterable<HTMLElement>) => {
      const vh = window.innerHeight
      const vw = window.innerWidth
      const list = Array.from(els)
      // All measuring first, then all writing, so the browser lays out once per frame.
      const values = list.map((el) => progress(el, el.getBoundingClientRect(), vh, vw))
      list.forEach((el, i) => paint(el, values[i], reduced))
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
            update([el]) // leave it settled, not half-way
          }
        }
        schedule()
      },
      { rootMargin: '40% 0px 40% 0px' },
    )

    const link = (el: HTMLElement) => {
      if (linked.has(el)) return
      linked.add(el)
      update([el])
      nearIo.observe(el)
    }

    // Auto-mark plain content so every page fills in as you scroll.
    const autoMark = (el: HTMLElement) => {
      if (el.hasAttribute('data-scroll') || el.closest('[data-scroll], [data-no-scroll], [role="dialog"], header, nav, footer')) return
      if (el.parentElement?.closest('[data-scroll]')) return
      // Leave alone anything another animation already drives (inline opacity/transform).
      if (el.closest('[style*="opacity"], [style*="transform"]')) return
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) return
      if (r.top < window.innerHeight * 0.9) return // already on the first screen
      el.setAttribute('data-scroll', 'rise')
    }

    const scan = (node: ParentNode) => {
      node.querySelectorAll<HTMLElement>(AUTO_SELECTOR).forEach(autoMark)
      if (node instanceof HTMLElement && node.hasAttribute('data-scroll')) link(node)
      node.querySelectorAll<HTMLElement>('[data-scroll]').forEach(link)
    }

    root.classList.add('reveal-on')
    scan(document)

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) scan(node)
        })
      }
    })
    mo.observe(document.body, { childList: true, subtree: true })

    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    // iOS momentum scrolling and Lenis both keep firing scroll; touchmove covers older WebKit.
    window.addEventListener('touchmove', schedule, { passive: true })

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('touchmove', schedule)
      nearIo.disconnect()
      mo.disconnect()
      root.classList.remove('reveal-on')
    }
  }, [])

  return null
}
