'use client'

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useLocale } from 'next-intl'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'

/** Remembered in the visitor's browser: subscribed (never show again) or closed (hide for 30 days). */
export const EMAIL_POPUP_STORAGE_KEY = 'fl-email-popup'
const SHOW_AFTER_MS = 15_000
const HIDE_AFTER_CLOSE_MS = 30 * 24 * 60 * 60 * 1000

/** Event that opens the pop-up on demand (the top bar sends it), even after it was closed. */
export const OPEN_EMAIL_POPUP_EVENT = 'fl:open-email-popup'

/** Cart and checkout pages: no pop-up and no top bar there, so nothing gets in the way of buying. */
export function isPurchasePath(pathname: string): boolean {
  return /\/(cart|checkout)(\/|$)/.test(pathname)
}

/** Called by any sign-up form, so a visitor who joined elsewhere never sees the pop-up. */
export function rememberEmailSignup() {
  try {
    localStorage.setItem(EMAIL_POPUP_STORAGE_KEY, JSON.stringify({ state: 'subscribed', at: Date.now() }))
  } catch {}
}

function shouldShow(): boolean {
  try {
    const raw = localStorage.getItem(EMAIL_POPUP_STORAGE_KEY)
    if (!raw) return true
    const saved = JSON.parse(raw) as { state?: string; at?: number }
    if (saved.state === 'subscribed') return false
    if (saved.state === 'closed' && typeof saved.at === 'number') return Date.now() - saved.at > HIDE_AFTER_CLOSE_MS
    return true
  } catch {
    return false
  }
}

const COPY = {
  en: {
    title: '10% off your first order',
    body: 'Join the Frontier Lab mycology community. We will email you a code for 10% off your first order.',
    placeholder: 'Your email',
    cta: 'Get my 10% code',
    privacy: 'No spam. Unsubscribe anytime.',
    error: 'Something went wrong. Please try again.',
    successTitle: 'Welcome to the community',
    successBody: 'Here is your code. We also sent it to your email. It works one time:',
    howTo: 'Enter it in the "Promo code" field on the checkout page.',
    customerBody: 'Thanks for joining. The 10% code is for first orders, and this email has already ordered with us.',
    savedBody: 'Thanks for joining. You are on the list.',
    copy: 'Copy code',
    copied: 'Copied',
    close: 'No thanks',
  },
  es: {
    title: '10% de descuento en tu primer pedido',
    body: 'Únete a la comunidad de micología de Frontier Lab. Te enviamos por correo un código de 10% de descuento en tu primer pedido.',
    placeholder: 'Tu correo electrónico',
    cta: 'Quiero mi código de 10%',
    privacy: 'Sin spam. Date de baja cuando quieras.',
    error: 'Algo salió mal. Intenta de nuevo.',
    successTitle: 'Te damos la bienvenida',
    successBody: 'Este es tu código. También te lo enviamos por correo. Funciona una sola vez:',
    howTo: 'Escríbelo en el campo "Promo code" de la página de pago.',
    customerBody: 'Gracias por unirte. El código de 10% es para primeros pedidos, y este correo ya hizo un pedido con nosotros.',
    savedBody: 'Gracias por unirte. Ya estás en la lista.',
    copy: 'Copiar código',
    copied: 'Copiado',
    close: 'No, gracias',
  },
}

export function EmailPopup() {
  const locale = useLocale() === 'es' ? 'es' : 'en'
  const t = COPY[locale]
  const pathname = usePathname() ?? ''
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [code, setCode] = useState<string | null>(null)
  const [alreadyCustomer, setAlreadyCustomer] = useState(false)
  const [copied, setCopied] = useState(false)

  // Never in the middle of buying.
  const blocked = isPurchasePath(pathname)

  useEffect(() => {
    if (blocked || !shouldShow()) return
    const timer = window.setTimeout(() => {
      if (shouldShow()) setOpen(true)
    }, SHOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [blocked])

  // The top bar can open the pop-up at any time, also for a visitor who closed it before.
  useEffect(() => {
    const openNow = () => {
      setStatus('idle')
      setCode(null)
      setOpen(true)
    }
    window.addEventListener(OPEN_EMAIL_POPUP_EVENT, openNow)
    return () => window.removeEventListener(OPEN_EMAIL_POPUP_EVENT, openNow)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    if (status === 'done') return
    try {
      localStorage.setItem(EMAIL_POPUP_STORAGE_KEY, JSON.stringify({ state: 'closed', at: Date.now() }))
    } catch {}
  }, [status])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return
    setStatus('loading')
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, locale }),
      })
      if (!res.ok) throw new Error('Subscribe failed')
      const data = await res.json()
      setCode(data.code ?? null)
      setAlreadyCustomer(Boolean(data.alreadyCustomer))
      setStatus('done')
      rememberEmailSignup()
    } catch {
      setStatus('error')
    }
  }

  const handleCopy = async () => {
    if (!code) return
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (blocked) return null

  return (
    <Modal isOpen={open} onClose={close} title={status === 'done' ? t.successTitle : t.title} size="sm">
      {status === 'done' ? (
        <div className="text-center">
          {code ? (
            <>
              <p className="text-cream-muted mb-5">{t.successBody}</p>
              <div className="inline-flex items-center gap-3 bg-surface border border-ds-border rounded-none px-5 py-3">
                <span className="font-mono text-xl font-bold text-accent tracking-widest">{code}</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="text-xs font-mono uppercase tracking-wider text-cream-muted hover:text-cream transition-colors"
                >
                  {copied ? t.copied : t.copy}
                </button>
              </div>
              <p className="text-cream-muted text-sm mt-5">{t.howTo}</p>
            </>
          ) : (
            <p className="text-cream-muted">{alreadyCustomer ? t.customerBody : t.savedBody}</p>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-cream-muted leading-relaxed">{t.body}</p>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.placeholder}
            required
            aria-label={t.placeholder}
            className="w-full bg-bg border border-ds-border rounded-none px-4 py-3 text-cream placeholder:text-cream-muted/40 text-base focus:outline-none focus:ring-2 focus:ring-amber/35 focus:border-amber/40"
          />
          <Button type="submit" isLoading={status === 'loading'} size="md" className="w-full">
            {t.cta}
          </Button>
          {status === 'error' && <p className="text-xs text-error font-mono">{t.error}</p>}
          <div className="flex items-center justify-between">
            <p className="text-xs text-cream-muted/60 font-mono">{t.privacy}</p>
            <button type="button" onClick={close} className="text-xs text-cream-muted hover:text-cream underline">
              {t.close}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
