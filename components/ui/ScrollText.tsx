import { createElement, Fragment } from 'react'
import type { CSSProperties } from 'react'

/**
 * A headline whose words come up one after another while you scroll, tied to the scroll
 * position like Apple's product pages: scroll down and the words rise in, scroll back and
 * they sink again. Driven by components/ui/RevealOnScroll.tsx (data-scroll="words").
 * Without JS or with reduced motion the headline is simply shown.
 */
export function ScrollText({
  text,
  as = 'h2',
  className,
}: {
  text: string
  as?: 'h1' | 'h2' | 'h3' | 'p'
  className?: string
}) {
  const words = text.split(/\s+/).filter(Boolean)
  const n = Math.max(words.length, 1)
  return createElement(
    as,
    { className, 'data-scroll': 'words' },
    words.map((word, i) => (
      <Fragment key={i}>
        <span className="rw" style={{ '--s': ((i / n) * 0.6).toFixed(3) } as CSSProperties}>
          {word}
        </span>
        {i < words.length - 1 ? ' ' : null}
      </Fragment>
    )),
  )
}
