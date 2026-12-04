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
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setError(data?.error ?? 'Could not create the partner')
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
        <Input label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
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
