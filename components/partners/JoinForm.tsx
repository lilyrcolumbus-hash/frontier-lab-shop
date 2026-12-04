'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'

interface JoinResult {
  code: string
  sampleRequested?: boolean
  referralLink: string
  dashboardLink: string
}

export interface SampleOption {
  variantId: string
  label: string
}

export function JoinForm({ commissionPercent, commissionDays, minPayout, sampleOptions }: { commissionPercent: number; commissionDays: number; minPayout: number; sampleOptions: SampleOption[] }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [profileUrl, setProfileUrl] = useState('')
  const [payoutInfo, setPayoutInfo] = useState('')
  const [agree, setAgree] = useState(false)
  const [website, setWebsite] = useState('') // honeypot
  const [wantsSample, setWantsSample] = useState(false)
  const [variantId, setVariantId] = useState('')
  const [shippingName, setShippingName] = useState('')
  const [line1, setLine1] = useState('')
  const [line2, setLine2] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [postalCode, setPostalCode] = useState('')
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
        body: JSON.stringify({
          name, email, code, profileUrl, payoutInfo, agree, website,
          ...(wantsSample ? { sample: { variantId, shippingName, line1, line2: line2 || undefined, city, state, postalCode } } : {}),
        }),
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
        {result.sampleRequested && (
          <p className="text-sm text-cream border border-ds-border p-3">
            Your free sample request is in. We review each one and will email you when it ships.
          </p>
        )}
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
        label="Your Instagram, TikTok, YouTube or website (full link)"
        type="url"
        placeholder="https://"
        value={profileUrl}
        onChange={(e) => setProfileUrl(e.target.value)}
        required
      />
      <Input
        label="PayPal email (where we pay your commission)"
        type="email"
        value={payoutInfo}
        onChange={(e) => setPayoutInfo(e.target.value)}
        required
      />
      {sampleOptions.length > 0 && (
        <div className="border border-ds-border p-4 space-y-3">
          <label className="flex items-start gap-2 text-sm text-cream cursor-pointer">
            <input type="checkbox" checked={wantsSample} onChange={(e) => setWantsSample(e.target.checked)} className="mt-1 accent-accent" />
            <span>
              <span className="font-semibold">Send me a free sample</span> of the product I want to promote (one per partner,
              US addresses only, subject to our approval).
            </span>
          </label>
          {wantsSample && (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-cream-muted mb-1.5" htmlFor="sample-product">Product</label>
                <select
                  id="sample-product"
                  value={variantId}
                  onChange={(e) => setVariantId(e.target.value)}
                  required
                  className="w-full rounded-none border border-ds-border bg-bg px-3 py-2 text-sm text-cream"
                >
                  <option value="">Choose a product…</option>
                  {sampleOptions.map((o) => <option key={o.variantId} value={o.variantId}>{o.label}</option>)}
                </select>
              </div>
              <Input label="Full name for the package" value={shippingName} onChange={(e) => setShippingName(e.target.value)} required />
              <Input label="Address" value={line1} onChange={(e) => setLine1(e.target.value)} required />
              <Input label="Apartment, suite (optional)" value={line2} onChange={(e) => setLine2(e.target.value)} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} required />
                <Input label="State" value={state} onChange={(e) => setState(e.target.value)} required />
              </div>
              <Input label="ZIP code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} required />
            </div>
          )}
        </div>
      )}
      {/* Honeypot: hidden from people, bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
      </div>
      <label className="flex items-start gap-2 text-sm text-cream-muted cursor-pointer">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 accent-accent" required />
        <span>
          I understand that: I earn {commissionPercent}% of the order subtotal (shipping and tax not included); commission is
          payable {commissionDays} days after each order and paid once a month by PayPal when at least ${minPayout} is payable; PayPal fees, if any,
          come out of my payment; orders I place myself, and refunded or cancelled orders, earn nothing; US partners may be asked
          for a W-9 tax form before the first payment; and Frontier Lab may close an account for misuse.
        </span>
      </label>
      {error && <p className="text-sm text-error">{error}</p>}
      <Button type="submit" isLoading={submitting}>Get my partner link</Button>
    </form>
  )
}
