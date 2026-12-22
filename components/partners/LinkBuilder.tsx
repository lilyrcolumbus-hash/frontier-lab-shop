'use client'

import { useState } from 'react'

/** A link with a Copy button, so partners can copy it on a phone without selecting text. */
export function CopyLinkBox({ link, label = 'Copy link' }: { link: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  async function copy() {
    setError('')
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('Could not copy. Select the link and copy it by hand.')
    }
  }

  return (
    <div className="border border-ds-border bg-surface p-3">
      <p className="break-all text-sm text-cream">{link}</p>
      <button type="button" onClick={copy} className="mt-2 text-xs font-medium text-accent hover:underline">
        {copied ? 'Copied ✓' : label}
      </button>
      {error && <p className="text-xs text-error mt-1">{error}</p>}
    </div>
  )
}
