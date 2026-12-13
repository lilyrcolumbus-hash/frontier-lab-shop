// Client-safe pieces of the referral code (no database imports, so the cart page can use them).
/** Letters, digits and dashes only — the shape a ?ref= code may have. */
export const REF_CODE_PATTERN = /^[a-zA-Z0-9-]{1,40}$/
export const REF_CODE_STORAGE_KEY = 'frontierlab_ref_code'

export function normalizeRefCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return REF_CODE_PATTERN.test(trimmed) ? trimmed.toUpperCase() : null
}

/**
 * How many days a referral link keeps counting after the visitor clicks it (owner's choice,
 * 2026-12-13: 90). A newer click on any partner link starts the clock again. null = never expires.
 * The /partners page reads this number, so changing it here changes what partners are told.
 */
export const REF_LINK_DAYS: number | null = 90

/** When the code was saved (milliseconds), so it can expire after REF_LINK_DAYS. */
export const REF_CODE_SAVED_AT_KEY = 'frontierlab_ref_code_saved_at'

/** Browser only: the saved referral code, or undefined when there is none or it has expired. */
export function readStoredRefCode(now: number = Date.now()): string | undefined {
  const code = localStorage.getItem(REF_CODE_STORAGE_KEY)
  if (!code) return undefined
  if (REF_LINK_DAYS === null) return code
  const savedAt = Number(localStorage.getItem(REF_CODE_SAVED_AT_KEY))
  if (!savedAt || now - savedAt > REF_LINK_DAYS * 24 * 60 * 60 * 1000) return undefined
  return code
}
