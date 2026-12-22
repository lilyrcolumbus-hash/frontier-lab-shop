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
  welcomeCode: string | null
  welcomeCodeAt: string | null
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
      header: 'Joined list',
      render: (s) => <span className="text-cream-muted">{new Date(s.createdAt).toLocaleDateString()}</span>,
    },
    {
      key: 'code',
      header: '10% code',
      align: 'right',
      render: (s) =>
        s.welcomeCode && s.welcomeCodeAt ? (
          <span className="text-cream-muted">
            <span className="font-mono text-cream">{s.welcomeCode}</span> · {new Date(s.welcomeCodeAt).toLocaleDateString()}
          </span>
        ) : (
          <span className="text-cream-muted/50">—</span>
        ),
    },
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="font-heading font-medium text-2xl text-cream">Subscribers</h1>
        {subscribers && <span className="text-sm text-cream-muted">{subscribers.length} total</span>}
      </div>
      <p className="text-sm text-cream-muted mb-6">
        Emails from the website pop-up and the home page &quot;Join The Community&quot; box. &quot;Joined list&quot; is the
        day the email was first saved. &quot;10% code&quot; is the person&apos;s one-time WELCOME code and the day it was first made
        and emailed. Emails that have already ordered get no code.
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
