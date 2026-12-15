'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { US_STATES, checkUsAddress, type UsAddressErrors } from '@/lib/us-address'

interface JoinResult {
  sampleRequested?: boolean
}

export interface SampleOption {
  variantId: string
  label: string
}

export function JoinForm({ commissionPercent, tierPercents, commissionDays, sampleOptions }: { commissionPercent: number; tierPercents: number[]; commissionDays: number; sampleOptions: SampleOption[] }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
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
  const [addressErrors, setAddressErrors] = useState<UsAddressErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<JoinResult | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (wantsSample) {
      const errors = checkUsAddress({ line1, city, state, postalCode })
      setAddressErrors(errors)
      if (Object.keys(errors).length > 0) {
        setError('Please check the shipping address for your free sample.')
        return
      }
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/partners/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, email, profileUrl, payoutInfo, agree, website,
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
        <h2 className="font-heading font-medium text-xl text-cream">Application received</h2>
        <p className="text-cream-muted text-sm">
          Thank you! We review every application ourselves, and you will hear from us at <span className="text-cream">{email}</span>{' '}
          <span className="font-semibold text-cream">within 1 to 2 business days</span>.
        </p>
        <ol className="space-y-2 text-sm text-cream-muted list-decimal pl-5">
          <li>We look at your profile.</li>
          <li>If you are approved, we email your personal link and your private dashboard. Your commission starts at {commissionPercent}% of each sale and grows to {tierPercents.join('% and ')}% as you sell more each month.</li>
          <li>You share your link. That is all you need to do.</li>
        </ol>
        {result.sampleRequested && (
          <p className="text-sm text-cream border border-ds-border p-3">
            Your free sample request is part of the same review. If it is approved, we email you when it ships.
          </p>
        )}
        <p className="text-xs text-cream-muted">Nothing arrived after 2 days? Check your spam folder, or write to us at smartgrowth.ly@usa.com.</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Input label="Your name or brand" value={name} onChange={(e) => setName(e.target.value)} required />
      <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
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
                  className={`w-full bg-surface border rounded-none px-4 py-3 text-cream font-body text-base transition-colors focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent ${addressErrors.state ? 'border-error' : 'border-ds-border'}`}
                >
                  <option value="">Choose a product…</option>
                  {sampleOptions.map((o) => <option key={o.variantId} value={o.variantId}>{o.label}</option>)}
                </select>
              </div>
              <Input label="Full name for the package" value={shippingName} onChange={(e) => setShippingName(e.target.value)} required />
              <Input label="Address" placeholder="123 W Wayne St" autoComplete="address-line1" value={line1} error={addressErrors.line1} onChange={(e) => setLine1(e.target.value)} required />
              <Input label="Apartment, suite (optional)" autoComplete="address-line2" value={line2} onChange={(e) => setLine2(e.target.value)} />
              <div className="grid grid-cols-2 gap-3">
                <Input label="City" autoComplete="address-level2" value={city} error={addressErrors.city} onChange={(e) => setCity(e.target.value)} required />
                <div>
                  <label className="block text-sm font-medium text-cream-muted mb-1.5" htmlFor="sample-state">State</label>
                  <select
                    id="sample-state"
                    autoComplete="address-level1"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    required
                    className={`w-full bg-surface border rounded-none px-4 py-3 text-cream font-body text-base transition-colors focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent ${addressErrors.state ? 'border-error' : 'border-ds-border'}`}
                  >
                    <option value="">Choose a state…</option>
                    {US_STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                  </select>
                  {addressErrors.state && <p className="mt-1.5 text-sm text-error">{addressErrors.state}</p>}
                </div>
              </div>
              <Input label="ZIP code" inputMode="numeric" autoComplete="postal-code" placeholder="45805" value={postalCode} error={addressErrors.postalCode} onChange={(e) => setPostalCode(e.target.value)} required />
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
          payable {commissionDays} days after each order and paid once a month by PayPal; PayPal fees, if any,
          come out of my payment; orders I place myself, and refunded or cancelled orders, earn nothing; and Frontier Lab may close an
          account for misuse.
        </span>
      </label>
      {error && <p className="text-sm text-error">{error}</p>}
      <Button type="submit" isLoading={submitting}>Apply to join</Button>
    </form>
  )
}
