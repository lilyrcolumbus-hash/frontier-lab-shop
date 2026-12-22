'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input } from '@/components/ui/Input'

export default function NewPartnerPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [commissionPercent, setCommissionPercent] = useState('')
  const [discountPercent, setDiscountPercent] = useState('')
  const [notes, setNotes] = useState('')
  const [payoutInfo, setPayoutInfo] = useState('')
  const [notEmailed, setNotEmailed] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const res = await fetch('/api/admin/partners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          code,
          commissionPercent: Number(commissionPercent),
          discountPercent: discountPercent ? Number(discountPercent) : 0,
          notes,
          payoutInfo,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setError(data?.error ?? 'Could not create the partner')
        return
      }
      const data = await res.json().catch(() => null)
      if (data?.emailed === false) {
        // Saved, but the welcome email could not go out: say so instead of leaving quietly.
        setNotEmailed(true)
        return
      }
      router.push('/admin/partners')
      router.refresh()
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  if (notEmailed) {
    return (
      <div className="max-w-md">
        <h1 className="font-heading font-medium text-2xl text-cream mb-6">Partner saved</h1>
        <p className="text-sm text-cream mb-4">
          The partner was saved, but the welcome email could not be sent. Go to Partners, use Copy dashboard link and
          Copy referral link, and send both to the partner yourself.
        </p>
        <a href="/admin/partners" className="text-accent hover:underline text-sm">Back to Partners</a>
      </div>
    )
  }

  return (
    <div className="max-w-md">
      <h1 className="font-heading font-medium text-2xl text-cream mb-6">Add partner</h1>
      <form onSubmit={handleSubmit} className="bg-surface border border-ds-border rounded-none p-6 space-y-4">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input
          label="Code (used in the referral link)"
          placeholder="MARIA"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          required
        />
        <Input
          label="Commission (% of the sale subtotal)"
          type="number"
          min={0}
          max={100}
          value={commissionPercent}
          onChange={(e) => setCommissionPercent(e.target.value)}
          required
        />
        <Input
          label="Customer discount % (optional)"
          type="number"
          min={0}
          max={100}
          placeholder="None"
          value={discountPercent}
          onChange={(e) => setDiscountPercent(e.target.value)}
        />
        <p className="text-xs text-cream-muted">
          Leave the discount empty if the link should only track sales. The store-wide first-order discount is made in Discounts.
        </p>
        <Input label="PayPal email (optional)" type="email" value={payoutInfo} onChange={(e) => setPayoutInfo(e.target.value)} />
        <Input label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p className="text-xs text-cream-muted">
          When you save, the partner gets the welcome email with their referral link and private dashboard.
        </p>
        {error && <p className="text-sm text-error">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-none bg-cream text-surface text-sm font-semibold hover:bg-cream/90 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Create partner'}
        </button>
      </form>
    </div>
  )
}
