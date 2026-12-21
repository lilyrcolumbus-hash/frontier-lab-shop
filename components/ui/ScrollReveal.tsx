'use client'

import { cn } from '@/lib/utils'

interface ScrollRevealProps {
  children: React.ReactNode
  delay?: number
  direction?: 'up' | 'down' | 'left' | 'right' | 'none'
  className?: string
  once?: boolean
  margin?: string
}

/**
 * A block that rises into place WITH the scroll (Apple-style, scroll-linked: see
 * RevealOnScroll, data-scroll="rise"). Scroll back and it goes back. The old props stay so
 * existing callers keep working; the motion now follows the scroll instead of a timer.
 */
export function ScrollReveal({ children, className }: ScrollRevealProps) {
  return (
    <div data-scroll="rise" className={cn(className)}>
      {children}
    </div>
  )
}

interface StaggerGridProps {
  children: React.ReactNode[]
  className?: string
  itemClassName?: string
  /** Kept for existing callers; the items now move with the scroll instead (see RevealOnScroll). */
  staggerDelay?: number
  baseDelay?: number
}

/** A grid whose items rise into place with the scroll, Apple-style (data-scroll="rise"). */
export function StaggerGrid({ children, className, itemClassName }: StaggerGridProps) {
  return (
    <div className={cn(className)}>
      {children.map((child, i) => (
        <div key={i} data-scroll="rise" className={cn(itemClassName)}>
          {child}
        </div>
      ))}
    </div>
  )
}
