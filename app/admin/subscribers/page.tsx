'use client'

import { useMemo, useState } from 'react'
import { useAdminList } from '@/components/admin/useAdminList'
import { ListState } from '@/components/admin/ListState'
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable'

interface Subscriber {
  id: string
  email: string
  locale: string
  createdAt: string
}

export default function AdminSubscribersPage() {
  const { data: subscribers, error, reload } = useAdminList<Subscriber>('/api/admin/subscribers', 'subscribers')
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    if (!subscribers) return []
    const q = query.trim().toLowerCase()
    return subscribers.filter((s) => !q || s.email.toLowerCase().includes(q))
  }, [subscribers, query])

  const columns: DataTableColumn<Subscriber>[] = [
    { key: 'email', header: 'Email', render: (s) => <span className="text-cream">{s.email}</span> },
    {
      key: 'locale',
      header: 'Language',
      render: (s) => <span className="text-cream-muted">{s.locale === 'es' ? 'Spanish' : 'English'}</span>,
    },
    {
      key: 'joined',
      header: 'Joined',
      align: 'right',
      render: (s) => <span className="text-cream-muted">{new Date(s.createdAt).toLocaleDateString()}</span>,
    },
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="font-heading font-medium text-2xl text-cream">Subscribers</h1>
        {subscribers && <span className="text-sm text-cream-muted">{subscribers.length} total</span>}
      </div>
      <p className="text-sm text-cream-muted mb-6">
        Emails from the website pop-up and the home page &quot;Join The Community&quot; box. New emails get a
        one-time WELCOME code for 10% off their first order.
      </p>

      <div className="mb-4">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search email"
          className="w-full max-w-xs px-3 py-2 rounded-none border border-ds-border bg-bg text-sm text-cream placeholder:text-cream-muted/60"
        />
      </div>

      {subscribers === null ? (
        <ListState error={error} onRetry={reload} />
      ) : (
        <DataTable columns={columns} rows={filtered} emptyLabel="No subscribers yet." />
      )}
    </div>
  )
}
