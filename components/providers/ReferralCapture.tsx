'use client'

import { Suspense, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { REF_CODE_PATTERN, REF_CODE_SAVED_AT_KEY, REF_CODE_STORAGE_KEY } from '@/lib/ref-code'

/**
 * Remembers ?ref=CODE from any page (a collaborator's link may point anywhere) so checkout can
 * attribute the sale later. Stored in localStorage so it survives the tab being closed; the server
 * re-validates the code at checkout, so a made-up value earns nobody anything.
 */
function Capture() {
  const searchParams = useSearchParams()
  useEffect(() => {
    const ref = searchParams.get('ref')
    if (ref && REF_CODE_PATTERN.test(ref)) {
      localStorage.setItem(REF_CODE_STORAGE_KEY, ref)
      localStorage.setItem(REF_CODE_SAVED_AT_KEY, String(Date.now())) // starts the REF_LINK_DAYS clock
    }
  }, [searchParams])
  return null
}

// useSearchParams needs a Suspense boundary or static pages fail to build.
export function ReferralCapture() {
  return (
    <Suspense fallback={null}>
      <Capture />
    </Suspense>
  )
}
