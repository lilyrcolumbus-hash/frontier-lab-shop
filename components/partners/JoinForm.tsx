'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'

interface JoinResult {
  code: string
  referralLink: string
  dashboardLink: string
}

export function JoinForm({ commissionPercent }: { commissionPercent: number }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [payoutInfo, setPayoutInfo] = useState('')
  const [agree, setAgree] = useState(false)
  const [website, setWebsite] = useState('') // honeypot
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<JoinResult | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await fetch('/api/partners/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, code, payoutInfo, agree, website }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error ?? 'Something went wrong. Please try again.')
        return
      }
      setResult(data as JoinResult)
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    return (
      <div className="border border-ds-border bg-surface p-6 space-y-4">
        <h2 className="font-heading font-medium text-xl text-cream">You are in!</h2>
        <p className="text-cream-muted text-sm">
          We also sent these links to your email. Every sale that comes through your link earns you {commissionPercent}% of
          the order subtotal.
        </p>
        <div>
          <p className="text-xs uppercase tracking-widest text-cream-muted mb-1">Your referral link</p>
          <p className="break-all text-sm text-cream">{result.referralLink}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-widest text-cream-muted mb-1">Your private dashboard (keep it to yourself)</p>
          <a href={result.dashboardLink} className="break-all text-sm text-accent hover:underline">{result.dashboardLink}</a>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Your name or brand" value={name} onChange={(e) => setName(e.target.value)} required />
      <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <Input
        label="Your code (3–24 letters, numbers or dashes)"
        placeholder="MARIA"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        required
      />
      <Input
        label="Where should we pay you? (PayPal or Zelle email / phone)"
        value={payoutInfo}
        onChange={(e) => setPayoutInfo(e.target.value)}
        required
      />
      {/* Honeypot: hidden from people, bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
      </div>
      <label className="flex items-start gap-2 text-sm text-cream-muted cursor-pointer">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 accent-accent" required />
        <span>
          I understand the commission is {commissionPercent}% of the order subtotal (shipping and tax not included), that
          orders I place myself earn nothing, and that refunded or cancelled orders earn no commission.
        </span>
      </label>
      {error && <p className="text-sm text-error">{error}</p>}
      <Button type="submit" isLoading={submitting}>Get my partner link</Button>
    </form>
  )
}
