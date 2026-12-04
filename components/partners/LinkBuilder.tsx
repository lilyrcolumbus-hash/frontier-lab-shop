'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/Input'

/** Turns any page of our shop into the partner's tracked link by adding ?ref=CODE. */
export function LinkBuilder({ code, siteUrl }: { code: string; siteUrl: string }) {
  const [pageUrl, setPageUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  let built = ''
  if (pageUrl.trim()) {
    try {
      const url = new URL(pageUrl.trim())
      if (url.origin === siteUrl) {
        url.searchParams.set('ref', code)
        built = url.toString()
      }
    } catch {
      built = ''
    }
  }

  async function copy() {
    setError('')
    try {
      await navigator.clipboard.writeText(built)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('Could not copy. Select the link and copy it by hand.')
    }
  }

  return (
    <div className="space-y-3">
      <Input
        label="Paste the address of any page of our shop"
        placeholder={`${siteUrl}/shop/…`}
        value={pageUrl}
        onChange={(e) => setPageUrl(e.target.value)}
      />
      {pageUrl.trim() && !built && <p className="text-xs text-error">That is not a page of {siteUrl}.</p>}
      {built && (
        <div className="border border-ds-border bg-surface p-3">
          <p className="break-all text-sm text-cream">{built}</p>
          <button type="button" onClick={copy} className="mt-2 text-xs font-medium text-accent hover:underline">
            {copied ? 'Copied ✓' : 'Copy link'}
          </button>
          {error && <p className="text-xs text-error mt-1">{error}</p>}
        </div>
      )}
    </div>
  )
}
