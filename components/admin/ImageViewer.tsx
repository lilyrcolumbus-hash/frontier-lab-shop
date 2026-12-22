'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

interface ImageViewerProps {
  images: string[]
  alts: string[]
  index: number
  onIndexChange: (index: number) => void
  onAltChange: (index: number, text: string) => void
  onClose: () => void
}

const MIN_ZOOM = 1
const MAX_ZOOM = 8
const ALT_RECOMMENDED = 125

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * Full-screen photo viewer for the product form: big image with zoom and pan, and the alt text
 * field right next to it, so the photo can be inspected closely while the description is written.
 *
 * Keys: Esc close, ←/→ previous/next photo, + / − zoom, 0 fit. Wheel zooms toward the cursor,
 * drag pans when zoomed, double-click toggles zoom. Shortcuts are ignored while typing in the
 * alt text field (except Esc).
 */
export function ImageViewer({ images, alts, index, onIndexChange, onAltChange, onClose }: ImageViewerProps) {
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null)
  const zoomRef = useRef(zoom)
  const offsetRef = useRef(offset)
  zoomRef.current = zoom
  offsetRef.current = offset

  const image = images[index]
  const alt = alts[index] ?? ''
  const hasPrevious = index > 0
  const hasNext = index < images.length - 1

  const resetView = useCallback(() => {
    setZoom(1)
    setOffset({ x: 0, y: 0 })
  }, [])

  // A new photo always opens fitted to the screen.
  useEffect(() => {
    resetView()
    setNaturalSize(null)
  }, [index, resetView])

  // Page behind must not scroll while the viewer is open.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  /** Zoom to `next`, keeping the point under (clientX, clientY) fixed on screen. */
  const zoomTo = useCallback((next: number, clientX?: number, clientY?: number) => {
    const stage = stageRef.current
    const current = zoomRef.current
    const target = clamp(next, MIN_ZOOM, MAX_ZOOM)
    if (target === current) return
    if (target === MIN_ZOOM) {
      setZoom(1)
      setOffset({ x: 0, y: 0 })
      return
    }
    let focusX = 0
    let focusY = 0
    if (stage && clientX !== undefined && clientY !== undefined) {
      const rect = stage.getBoundingClientRect()
      focusX = clientX - (rect.left + rect.width / 2)
      focusY = clientY - (rect.top + rect.height / 2)
    }
    const ratio = target / current
    setZoom(target)
    setOffset({
      x: focusX - (focusX - offsetRef.current.x) * ratio,
      y: focusY - (focusY - offsetRef.current.y) * ratio,
    })
  }, [])

  // Wheel must be a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18
      zoomTo(zoomRef.current * factor, event.clientX, event.clientY)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [zoomTo])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return
      if (event.key === 'ArrowLeft' && hasPrevious) onIndexChange(index - 1)
      else if (event.key === 'ArrowRight' && hasNext) onIndexChange(index + 1)
      else if (event.key === '+' || event.key === '=') zoomTo(zoomRef.current * 1.4)
      else if (event.key === '-' || event.key === '_') zoomTo(zoomRef.current / 1.4)
      else if (event.key === '0') resetView()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hasNext, hasPrevious, index, onClose, onIndexChange, resetView, zoomTo])

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (zoomRef.current <= 1) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: offsetRef.current.x,
      originY: offsetRef.current.y,
      moved: false,
    }
    setIsDragging(true)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
    setOffset({ x: drag.originX + dx, y: drag.originY + dy })
  }

  const onPointerUp = () => {
    dragRef.current = null
    setIsDragging(false)
  }

  const onDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (zoomRef.current > 1) resetView()
    else zoomTo(3, event.clientX, event.clientY)
  }

  const zoomPercent = Math.round(zoom * 100)

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
    >
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-white/15 text-sm">
        <span className="font-medium">
          Photo {index + 1} of {images.length}
          {index === 0 && <span className="ml-2 text-xs bg-white/15 px-1.5 py-0.5">Main</span>}
        </span>
        {naturalSize && (
          <span className="text-xs text-white/60">
            {naturalSize.width} × {naturalSize.height} px
          </span>
        )}

        <div className="flex items-center gap-1 ml-auto">
          <button type="button" onClick={() => zoomTo(zoom / 1.4)} aria-label="Zoom out" className="w-8 h-8 border border-white/25 hover:bg-white/10">−</button>
          <span className="w-14 text-center tabular-nums text-xs">{zoomPercent}%</span>
          <button type="button" onClick={() => zoomTo(zoom * 1.4)} aria-label="Zoom in" className="w-8 h-8 border border-white/25 hover:bg-white/10">+</button>
          <button type="button" onClick={resetView} className="px-2 h-8 border border-white/25 hover:bg-white/10 text-xs">Fit</button>
          <button
            type="button"
            onClick={() => {
              if (naturalSize && stageRef.current) {
                // 100% = one image pixel per screen pixel
                const fitted = Math.min(
                  stageRef.current.clientWidth / naturalSize.width,
                  stageRef.current.clientHeight / naturalSize.height,
                  1
                )
                zoomTo(1 / fitted)
              }
            }}
            className="px-2 h-8 border border-white/25 hover:bg-white/10 text-xs"
          >
            Actual size
          </button>
          <a
            href={image}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2 h-8 inline-flex items-center border border-white/25 hover:bg-white/10 text-xs"
          >
            Open original
          </a>
          <button type="button" onClick={onClose} aria-label="Close viewer" className="px-3 h-8 border border-white/25 hover:bg-white/10 text-xs">
            Close (Esc)
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
        {/* Photo */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={stageRef}
            className={`relative flex-1 min-h-0 overflow-hidden select-none touch-none ${
              zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={onDoubleClick}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={image}
              src={image}
              alt={alt}
              draggable={false}
              onLoad={(event) =>
                setNaturalSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
              }
              className="absolute inset-0 m-auto max-w-full max-h-full object-contain"
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                transition: isDragging ? 'none' : 'transform 120ms ease-out',
              }}
            />

            {hasPrevious && (
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); onIndexChange(index - 1) }}
                onDoubleClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-14 bg-black/60 border border-white/25 hover:bg-black/80 text-xl"
              >
                ‹
              </button>
            )}
            {hasNext && (
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); onIndexChange(index + 1) }}
                onDoubleClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-14 bg-black/60 border border-white/25 hover:bg-black/80 text-xl"
              >
                ›
              </button>
            )}
          </div>

          {/* Thumbnails */}
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto p-2 border-t border-white/15">
              {images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => onIndexChange(i)}
                  aria-label={`Show photo ${i + 1}`}
                  className={`relative w-14 h-14 flex-shrink-0 border-2 ${i === index ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  {!(alts[i] ?? '').trim() && (
                    <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-amber-bright" title="No alt text yet" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Alt text */}
        <aside className="lg:w-80 flex-shrink-0 border-t lg:border-t-0 lg:border-l border-white/15 p-4 overflow-y-auto">
          <label htmlFor="viewer-alt" className="block text-sm font-medium mb-1.5">
            Alt text — photo {index + 1}
          </label>
          <textarea
            id="viewer-alt"
            value={alt}
            onChange={(event) => onAltChange(index, event.target.value)}
            rows={5}
            placeholder="Describe what is in the photo, e.g. Blue Oyster mushrooms growing from a fruiting block"
            className="w-full bg-black/40 border border-white/25 p-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white"
          />
          <p className={`mt-1 text-xs ${alt.length > ALT_RECOMMENDED ? 'text-amber-bright' : 'text-white/60'}`}>
            {alt.length} / {ALT_RECOMMENDED} characters recommended
            {!alt.trim() && ' — no alt text yet'}
          </p>

          <div className="mt-4 text-xs text-white/60 space-y-1.5">
            <p>Say what is visible, as if describing it to someone who cannot see it. Do not start with “image of”.</p>
            <p>Changes are kept in the form. Press “Save changes” on the product page to store them.</p>
          </div>

          <div className="mt-4 text-xs text-white/50 border-t border-white/15 pt-3 space-y-1">
            <p><span className="text-white/80">Scroll</span> or <span className="text-white/80">+ / −</span> to zoom</p>
            <p><span className="text-white/80">Drag</span> to move when zoomed · <span className="text-white/80">double-click</span> to zoom</p>
            <p><span className="text-white/80">← →</span> previous / next · <span className="text-white/80">0</span> fit · <span className="text-white/80">Esc</span> close</p>
          </div>
        </aside>
      </div>
    </div>
  )
}
