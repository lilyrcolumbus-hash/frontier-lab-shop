// Client-safe pieces of the referral code (no database imports, so the cart page can use them).
/** Letters, digits and dashes only — the shape a ?ref= code may have. */
export const REF_CODE_PATTERN = /^[a-zA-Z0-9-]{1,40}$/
export const REF_CODE_STORAGE_KEY = 'frontierlab_ref_code'

export function normalizeRefCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return REF_CODE_PATTERN.test(trimmed) ? trimmed.toUpperCase() : null
}
