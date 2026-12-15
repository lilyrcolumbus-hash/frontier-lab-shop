'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/Input'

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

/**
 * Turns a pasted address of our shop into the partner's tracked link by adding ?ref=CODE.
 * Accepts the address with or without "https://" and with or without "www.", and always
 * builds the link on the shop's own address.
 */
export function buildPartnerLink(pasted: string, code: string, siteUrl: string): string {
  const text = pasted.trim()
  if (!text) return ''
  try {
    const site = new URL(siteUrl)
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, '')
    if (bareHost(url.hostname) !== bareHost(site.hostname)) return ''
    const built = new URL(url.pathname + url.search + url.hash, site.origin)
    built.searchParams.set('ref', code)
    return built.toString()
  } catch {
    return ''
  }
}

export function LinkBuilder({ code, siteUrl }: { code: string; siteUrl: string }) {
  const [pageUrl, setPageUrl] = useState('')
  const built = buildPartnerLink(pageUrl, code, siteUrl)

  return (
    <div className="space-y-3">
      <Input
        label="Link to one product"
        hint="Paste a product page address to get your link for that product. Sales through it count for you too."
        placeholder={`${siteUrl}/shop/…`}
        value={pageUrl}
        onChange={(e) => setPageUrl(e.target.value)}
      />
      {pageUrl.trim() && !built && <p className="text-xs text-error">That is not a page of {siteUrl}.</p>}
      {built && <CopyLinkBox link={built} />}
    </div>
  )
}
