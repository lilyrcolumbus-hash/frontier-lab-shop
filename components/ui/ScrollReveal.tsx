'use client'

import { useRef } from 'react'
import { motion, useInView } from 'framer-motion'
import { cn } from '@/lib/utils'

interface ScrollRevealProps {
  children: React.ReactNode
  delay?: number
  direction?: 'up' | 'down' | 'left' | 'right' | 'none'
  className?: string
  once?: boolean
  margin?: string
}

const dirMap = {
  up:    { y: 48, x: 0 },
  down:  { y: -30, x: 0 },
  left:  { y: 0, x: 40 },
  right: { y: 0, x: -40 },
  none:  { y: 0, x: 0 },
}

export function ScrollReveal({
  children,
  delay = 0,
  direction = 'up',
  className,
  once = true,
  margin = '-8% 0px',
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null)
  const isInView = useInView(ref, { once, margin: margin as Parameters<typeof useInView>[1] extends { margin?: infer M } ? M : never })

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, scale: 0.97, ...dirMap[direction] }}
      animate={isInView ? { opacity: 1, x: 0, y: 0, scale: 1 } : {}}
      transition={{ duration: 1, delay, ease: [0.16, 1, 0.3, 1] }}
      className={cn(className)}
    >
      {children}
    </motion.div>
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
