'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatPrice } from '@/lib/utils'
import { useAdminList } from '@/components/admin/useAdminList'
import { ListState } from '@/components/admin/ListState'
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable'
import { StatusPill } from '@/components/admin/StatusPill'
import { Input } from '@/components/ui/Input'

interface AdminPartner {
  id: string
  name: string
  email: string
  code: string
  discountPercent: number
  commissionPercent: number
  active: boolean
  status: string
  salesCount: number
  revenue: number
  commissionEarned: number
  commissionPaid: number
  commissionOwed: number
  commissionReady: number
  commissionPending: number
  canPayNow: boolean
  payoutInfo: string
  notes: string
  links: { home: string; shop: string }
  dashboardLink: string | null
  sample: { status: string; productName: string; orderId: string | null; address: string } | null
  createdAt: string
  source: string
  decidedAt: string | null
  canApplyAgainFrom: string | null
  minSales: { required: number; salesInWindow: number; checksFrom: string; warnedAt: string | null; deadline: string | null; turnedOffAt: string | null }
}

// Dates in the admin read like "Dec 14, 2026" (New York time, where the store is run).
const formatDay = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }) : null

function PartnerDates({ p }: { p: AdminPartner }) {
  const lines: string[] = [`${p.source === 'signup' ? 'Applied' : 'Added'}: ${formatDay(p.createdAt)}`]
  if (p.status === 'approved' && p.source === 'signup') lines.push(`Approved: ${formatDay(p.decidedAt) ?? 'not saved'}`)
  if (p.status === 'rejected') {
    lines.push(`Rejected: ${formatDay(p.decidedAt) ?? 'not saved'}`)
    if (p.canApplyAgainFrom) lines.push(`Can apply again: ${formatDay(p.canApplyAgainFrom)}`)
  }
  return (
    <div className="mt-1 space-y-0.5">
      {lines.map((line) => <div key={line} className="text-xs text-cream-muted whitespace-nowrap">{line}</div>)}
    </div>
  )
}

// Where the partner stands on the sales minimum. The daily job does the warning and the turning off by itself.
function MinimumLine({ p }: { p: AdminPartner }) {
  const m = p.minSales
  let text: string
  let tone = 'text-cream-muted'
  if (m.turnedOffAt && !p.active) {
    text = `Link turned off ${formatDay(m.turnedOffAt)}: under ${m.required} sales`
    tone = 'text-error'
  } else if (!p.active) {
    return null
  } else if (new Date(m.checksFrom) > new Date()) {
    text = `No sales minimum until ${formatDay(m.checksFrom)}`
  } else if (m.warnedAt) {
    text = `Warned ${formatDay(m.warnedAt)}: ${m.salesInWindow}/${m.required} sales. Link turns off ${formatDay(m.deadline)} if still under`
    tone = 'text-amber'
  } else {
    text = `Sales minimum: ${m.salesInWindow}/${m.required} in the last 3 months`
  }
  return <div className={`mt-1 text-xs ${tone}`}>{text}</div>
}

type Tab = 'applications' | 'active' | 'rejected'

// Which columns each tab shows. Applications only need what helps decide; money columns are for active partners.
const TAB_COLUMNS: Record<Tab, string[]> = {
  applications: ['partner', 'rates', 'sample', 'status', 'actions'],
  active: ['partner', 'code', 'rates', 'link', 'dashboard', 'sales', 'owed', 'sample', 'status', 'actions'],
  rejected: ['partner', 'sample', 'status'],
}

const tabOf = (p: AdminPartner): Tab => (p.status === 'pending' ? 'applications' : p.status === 'rejected' ? 'rejected' : 'active')

export default function AdminPartnersPage() {
  const { data: partners, error, reload, meta } = useAdminList<AdminPartner>('/api/admin/partners', 'partners')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState('')
  const sheetConfigured = meta.sheetConfigured === true
  const [tab, setTab] = useState<Tab | null>(null)
  const [editing, setEditing] = useState<{ id: string; name: string; code: string; commissionPercent: string; payoutInfo: string; notes: string } | null>(null)

  function startEdit(p: AdminPartner) {
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setEditing({ id: p.id, name: p.name, code: p.code, commissionPercent: String(p.commissionPercent), payoutInfo: p.payoutInfo, notes: p.notes })
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    const { id, name, code, commissionPercent, payoutInfo, notes } = editing
    setBusyId(id)
    setMessage('')
    try {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edit: { code, commissionPercent: Number(commissionPercent), payoutInfo, notes } }),
      })
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
      if (!res.ok) {
        setMessage(String(data?.error ?? 'That did not work'))
        return
      }
      setEditing(null)
      setMessage(`Changes saved for ${name}`)
      void reload()
    } catch {
      setMessage('Could not reach the server. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  async function send(url: string, init: RequestInit, id: string, okMessage: (data: Record<string, unknown>) => string) {
    setBusyId(id)
    setMessage('')
    try {
      const res = await fetch(url, init)
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
      if (!res.ok) {
        setMessage(String(data?.error ?? 'That did not work'))
        return
      }
      setMessage(okMessage(data ?? {}))
      void reload()
    } catch {
      setMessage('Could not reach the server. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const patch = (p: AdminPartner, body: object, okMessage: (data: Record<string, unknown>) => string) =>
    send(`/api/admin/partners/${p.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, p.id, okMessage)

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      setMessage('Could not copy. Select the link and copy it by hand.')
    }
  }

  const columns: DataTableColumn<AdminPartner>[] = [
    {
      key: 'partner',
      header: 'Partner',
      render: (p) => (
        <div>
          <div className="font-semibold text-cream">{p.name}</div>
          <div className="text-xs text-cream-muted">{p.email}</div>
          <div className="text-xs text-cream-muted">PayPal: {p.payoutInfo || '—'}</div>
          {p.notes && <div className="text-xs text-cream-muted break-all">{p.notes}</div>}
        </div>
      ),
    },
    { key: 'code', header: 'Code', render: (p) => <span className="font-mono text-cream">{p.code}</span> },
    {
      key: 'rates',
      header: 'Rates',
      render: (p) => (
        <span className="text-cream-muted">
          {p.commissionPercent}% commission{p.discountPercent ? ` · ${p.discountPercent}% customer discount` : ''}
        </span>
      ),
    },
    {
      key: 'link',
      header: 'Referral link',
      render: (p) => (
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); void copy(p.links.home) }}
          className="text-xs text-accent hover:underline text-left break-all"
          title="Copy link"
        >
          {copied === p.links.home ? 'Copied ✓' : p.links.home}
        </button>
      ),
    },
    {
      key: 'dashboard',
      header: 'Dashboard',
      render: (p) =>
        p.dashboardLink ? (
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); void copy(p.dashboardLink!) }}
            className="text-xs font-medium text-accent hover:underline text-left whitespace-nowrap"
            title="Copy the partner's private dashboard link, to send it to them"
          >
            {copied === p.dashboardLink ? 'Copied ✓' : 'Copy dashboard link'}
          </button>
        ) : (
          <span className="text-cream-muted">—</span>
        ),
    },
    { key: 'sales', header: 'Sales', render: (p) => <span className="text-cream-muted">{p.salesCount} · {formatPrice(p.revenue)}</span> },
    {
      key: 'owed',
      header: 'Commission',
      render: (p) => (
        <span className="text-cream-muted">
          <span className="text-cream font-semibold">{formatPrice(p.commissionReady)}</span> ready to pay
          {p.commissionPending > 0 && <> · {formatPrice(p.commissionPending)} maturing</>} · {formatPrice(p.commissionPaid)} paid
        </span>
      ),
    },
    {
      key: 'sample',
      header: 'Free sample',
      render: (p) => {
        if (!p.sample) return <span className="text-cream-muted">—</span>
        return (
          <div className="text-xs text-cream-muted max-w-[220px]">
            <div className="text-cream font-semibold">{p.sample.productName}</div>
            <div>{p.sample.address}</div>
            {p.sample.status === 'pending' ? (
              <div className="mt-1 flex gap-3">
                <button
                  onClick={(e) => { e.preventDefault(); void patch(p, { sample: 'approve' }, () => `Sample approved for ${p.name}: a $0 order was created, ready to ship`) }}
                  disabled={busyId === p.id}
                  className="font-medium text-accent hover:underline disabled:opacity-40"
                >
                  Approve (not charged)
                </button>
                <button
                  onClick={(e) => { e.preventDefault(); void patch(p, { sample: 'reject' }, () => `Sample rejected for ${p.name}`) }}
                  disabled={busyId === p.id}
                  className="font-medium text-cream-muted hover:underline disabled:opacity-40"
                >
                  Reject
                </button>
              </div>
            ) : (
              <div className="mt-1">
                {p.sample.status === 'approved' && p.sample.orderId ? (
                  <Link href={`/admin/orders/${p.sample.orderId}`} className="text-accent hover:underline">Approved — view order</Link>
                ) : (
                  <span>Rejected</span>
                )}
              </div>
            )}
          </div>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => (
        <div>
          {p.status === 'pending' ? (
            <span className="text-xs font-semibold text-amber">Waiting for approval</span>
          ) : p.status === 'rejected' ? (
            <span className="text-xs text-cream-muted">Rejected</span>
          ) : (
            <StatusPill status={p.active ? 'active' : 'archived'} />
          )}
          {p.status === 'approved' && <MinimumLine p={p} />}
          <PartnerDates p={p} />
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) =>
        p.status === 'pending' ? (
          <div className="flex flex-col items-end gap-1">
            <button
              onClick={(e) => { e.preventDefault(); void patch(p, { decision: 'approve' }, () => `${p.name} approved: their link and dashboard were emailed to them`) }}
              disabled={busyId === p.id}
              className="text-xs font-semibold text-accent hover:underline disabled:opacity-40"
            >
              Approve
            </button>
            <button
              onClick={(e) => { e.preventDefault(); if (window.confirm(`Reject ${p.name}? They will get a polite email.`)) void patch(p, { decision: 'reject' }, () => `${p.name} rejected`) }}
              disabled={busyId === p.id}
              className="text-xs font-medium text-cream-muted hover:underline disabled:opacity-40"
            >
              Reject
            </button>
          </div>
        ) : p.status === 'rejected' ? null : (
        <div className="flex flex-col items-end gap-1">
          <button
            onClick={(e) => { e.preventDefault(); startEdit(p) }}
            disabled={busyId === p.id}
            className="text-xs font-semibold text-accent hover:underline disabled:opacity-40"
          >
            Edit
          </button>
          <button
            onClick={(e) => { e.preventDefault(); void patch(p, { markCommissionsPaid: true }, (d) => `Marked ${String(d.marked ?? 0)} sale(s) as paid for ${p.name}`) }}
            disabled={busyId === p.id || !p.canPayNow}
            title={p.canPayNow ? 'Mark the ready commission as paid' : 'Nothing payable yet: commissions are payable 30 days after the order'}
            className="text-xs font-medium text-accent hover:underline disabled:opacity-40 disabled:no-underline"
          >
            Mark paid
          </button>
          <button
            onClick={(e) => {
              e.preventDefault()
              const turnedOffByMinimum = !p.active && p.minSales.turnedOffAt
              if (turnedOffByMinimum && !window.confirm(`Reactivate ${p.name}'s link? They get a new 3 months with no sales minimum.`)) return
              void patch(p, { active: !p.active }, () => (turnedOffByMinimum ? `${p.name}'s link is on again, with a new 3 months` : `${p.name} is now ${p.active ? 'inactive' : 'active'}`))
            }}
            disabled={busyId === p.id}
            className="text-xs font-medium text-cream-muted hover:underline disabled:opacity-40"
          >
            {p.active ? 'Deactivate' : p.minSales.turnedOffAt ? 'Reactivate link' : 'Activate'}
          </button>
        </div>
        ),
    },
  ]

  const counts: Record<Tab, number> = { applications: 0, active: 0, rejected: 0 }
  for (const p of partners ?? []) counts[tabOf(p)] += 1
  // Open on Applications while someone is waiting for a decision, otherwise on Active partners.
  const currentTab: Tab = tab ?? (counts.applications > 0 ? 'applications' : 'active')
  const rows = (partners ?? []).filter((p) => tabOf(p) === currentTab)
  const tabColumns = columns.filter((c) => TAB_COLUMNS[currentTab].includes(c.key))
  const samplesWaiting = (partners ?? []).filter((p) => tabOf(p) === 'active' && p.sample?.status === 'pending').length
  const tabs: { key: Tab; label: string }[] = [
    { key: 'applications', label: 'Applications' },
    { key: 'active', label: 'Active partners' },
    { key: 'rejected', label: 'Rejected' },
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="font-heading font-medium text-2xl text-cream">Partners</h1>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busyId === 'resync' || !sheetConfigured}
            onClick={() => void send('/api/admin/partners/resync', { method: 'POST' }, 'resync', (d) => `Sheet updated: ${String(d.partners)} partner(s), ${String(d.sales)} sale(s)`)}
            title={sheetConfigured ? 'Rebuild the Google Sheet from the database' : 'The Google Sheet is not connected yet'}
            className="px-4 py-2 rounded-none border border-ds-border text-sm text-cream hover:bg-surface disabled:opacity-40"
          >
            Resync sheet
          </button>
          <Link href="/admin/partners/new" className="px-4 py-2 rounded-none bg-cream text-surface text-sm font-semibold hover:bg-cream/90 transition-colors">
            Add partner
          </Link>
        </div>
      </div>
      <p className="text-sm text-cream-muted mb-5">
        Each partner gets a referral link. Sales that come through it are tracked, and the commission is worked out on the
        order subtotal (shipping and tax left out) when the order is placed.
      </p>

      <div className="flex gap-1 border-b border-ds-border mb-4" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={currentTab === t.key}
            onClick={() => { setTab(t.key); setEditing(null) }}
            className={`px-4 py-2 text-sm -mb-px border-b-2 transition-colors ${
              currentTab === t.key ? 'border-accent text-cream font-semibold' : 'border-transparent text-cream-muted hover:text-cream'
            }`}
          >
            {t.label} ({counts[t.key]})
          </button>
        ))}
      </div>

      {currentTab === 'applications' && counts.applications > 0 && (
        <p className="text-sm font-semibold text-amber border border-amber/30 bg-amber/10 p-3 mb-3">
          {counts.applications} application(s) waiting for your decision. Look at their profile link, then Approve or Reject. Applicants were told to expect an answer within 1 to 2 business days.
        </p>
      )}

      {currentTab === 'active' && samplesWaiting > 0 && (
        <p className="text-sm font-semibold text-amber border border-amber/30 bg-amber/10 p-3 mb-3">
          {samplesWaiting} free sample request(s) waiting for your decision. See the Free sample column.
        </p>
      )}

      {message && <p className="text-sm text-cream mb-3">{message}</p>}

      {editing && (
        <form onSubmit={saveEdit} className="bg-surface border border-ds-border rounded-none p-6 mb-5 max-w-md space-y-4">
          <h2 className="font-heading font-medium text-lg text-cream">Edit {editing.name}</h2>
          <Input
            label="Code (used in the referral link)"
            value={editing.code}
            onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
            required
          />
          <p className="text-xs text-cream-muted">If you change the code, links the partner already shared stop tracking sales. Send them the new link.</p>
          <Input
            label="Commission (% of the sale subtotal)"
            type="number"
            min={0}
            max={100}
            value={editing.commissionPercent}
            onChange={(e) => setEditing({ ...editing, commissionPercent: e.target.value })}
            required
          />
          <p className="text-xs text-cream-muted">A new rate counts for new sales only. Sales already made keep their commission.</p>
          <Input label="PayPal email" type="email" value={editing.payoutInfo} onChange={(e) => setEditing({ ...editing, payoutInfo: e.target.value })} />
          <Input label="Notes" value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busyId === editing.id}
              className="px-4 py-2 rounded-none bg-cream text-surface text-sm font-semibold hover:bg-cream/90 disabled:opacity-50"
            >
              {busyId === editing.id ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-none border border-ds-border text-sm text-cream hover:bg-surface">
              Cancel
            </button>
          </div>
        </form>
      )}

      {partners === null ? (
        <ListState error={error} onRetry={reload} />
      ) : (
        <DataTable
          columns={tabColumns}
          rows={rows}
          emptyLabel={currentTab === 'applications' ? 'No applications waiting.' : currentTab === 'active' ? 'No active partners yet.' : 'No rejected applications.'}
        />
      )}
    </div>
  )
}
