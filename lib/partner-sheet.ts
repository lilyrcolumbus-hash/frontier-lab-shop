import { createSign } from 'node:crypto'

/**
 * One-way mirror of partners and attributed sales into a Google Sheet. The database stays the
 * source of truth; every function here swallows its own failure (and logs it) because a Sheets
 * outage must never fail a webhook for a payment that already happened or an admin action.
 * Sales rows carry no customer data — only the order id and the amounts.
 */

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets'
const PARTNERS_TAB = 'Partners'
const SALES_TAB = 'Sales'

interface SheetConfig {
  email: string
  privateKey: string
  sheetId: string
}

function readConfig(): SheetConfig | null {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY
  const sheetId = process.env.PARTNERS_SHEET_ID
  if (!email || !rawKey || !sheetId) return null
  // The key is stored in one line with literal "\n" sequences.
  return { email, privateKey: rawKey.replace(/\\n/g, '\n'), sheetId }
}

const base64Url = (input: Buffer | string) => Buffer.from(input).toString('base64url')

let cachedToken: { value: string; expiresAt: number } | null = null

async function getAccessToken(config: SheetConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value

  const now = Math.floor(Date.now() / 1000)
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64Url(
    JSON.stringify({ iss: config.email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
  )
  const signer = createSign('RSA-SHA256')
  signer.update(`${header}.${claims}`)
  const signature = signer.sign(config.privateKey).toString('base64url')

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${signature}`,
    }),
  })
  const data = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null
  if (!res.ok || !data?.access_token) throw new Error(`Google token request failed (${res.status})`)
  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 }
  return data.access_token
}

async function sheetsFetch(config: SheetConfig, path: string, init?: RequestInit) {
  const token = await getAccessToken(config)
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${config.sheetId}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Sheets API ${res.status}: ${detail.slice(0, 200)}`)
  }
  return res.json() as Promise<{ values?: string[][] }>
}

async function readColumnA(config: SheetConfig, tab: string): Promise<string[]> {
  const data = await sheetsFetch(config, `/values/${encodeURIComponent(`${tab}!A:A`)}`)
  return (data.values ?? []).map((row) => row[0] ?? '')
}

/**
 * Updates the row whose column A equals `key`, or writes it into the first empty row after the data.
 * Row 1 is the header. Writing into an existing empty row (instead of inserting one) keeps the
 * date, % and $ formats already set on the sheet; an inserted row would copy the header's style.
 */
async function upsertRow(config: SheetConfig, tab: string, key: string, row: (string | number)[]) {
  const keys = await readColumnA(config, tab)
  const index = keys.findIndex((value, i) => i > 0 && value === key)
  const rowNumber = index === -1 ? Math.max(keys.length, 1) + 1 : index + 1
  await sheetsFetch(config, `/values/${encodeURIComponent(`${tab}!A${rowNumber}`)}?valueInputOption=USER_ENTERED`, {
    method: 'PUT',
    body: JSON.stringify({ values: [row] }),
  })
}

const capitalize = (text: string) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '')
const dollars = (cents: number | null | undefined) => ((cents ?? 0) / 100).toFixed(2)
const day = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 10) : '')

export interface SheetPartner {
  code: string
  name: string
  email: string
  referralLink: string
  discountPercent: number
  commissionPercent: number
  active: boolean
  createdAt: Date
  /** 'pending' | 'approved' | 'rejected' — the application stage, shown as Pending / Approved / Rejected. */
  status: string
}

export interface SheetSale {
  orderId: string
  createdAt: Date
  partnerCode: string
  subtotal: number
  discount: number
  commission: number | null
  status: string
  commissionPaid: boolean
  commissionPaidAt: Date | null
}

const partnerRow = (p: SheetPartner) => [
  p.code, p.name, p.email, p.referralLink, p.discountPercent, p.commissionPercent, p.active ? 'yes' : 'no', day(p.createdAt),
  capitalize(p.status),
]
const saleRow = (s: SheetSale) => [
  s.orderId, day(s.createdAt), s.partnerCode, dollars(s.subtotal), dollars(s.discount), dollars(s.commission),
  s.status, s.commissionPaid ? 'yes' : 'no', day(s.commissionPaidAt),
]

/** Runs a sync step; on any failure logs with context and returns false. Never throws. */
async function safely(label: string, work: (config: SheetConfig) => Promise<void>): Promise<boolean> {
  const config = readConfig()
  if (!config) {
    console.warn(`[partner-sheet] ${label}: sheet sync is not configured, skipping`)
    return false
  }
  try {
    await work(config)
    return true
  } catch (err) {
    console.error(`[partner-sheet] ${label} failed`, err)
    return false
  }
}

export const syncPartnerToSheet = (partner: SheetPartner) =>
  safely(`partner ${partner.code}`, (config) => upsertRow(config, PARTNERS_TAB, partner.code, partnerRow(partner)))

export const syncSaleToSheet = (sale: SheetSale) =>
  safely(`sale ${sale.orderId}`, (config) => upsertRow(config, SALES_TAB, sale.orderId, saleRow(sale)))

/**
 * Deletes the data rows whose column A key is not in `keep` — rows for partners or orders that no
 * longer exist in the database (for example, deleted straight in Supabase). Whole rows are removed
 * (not cleared), so the rows below move up with their formats and no gaps are left. The header row
 * is never touched. Rows are deleted bottom-up so the indexes stay right.
 */
async function removeRowsNotIn(config: SheetConfig, tab: string, keep: Set<string>): Promise<number> {
  const keys = await readColumnA(config, tab)
  const stale = keys
    .map((key, index) => ({ key: key.trim(), index }))
    .filter(({ key, index }) => index > 0 && key !== '' && !keep.has(key))
    .map(({ index }) => index)
  if (stale.length === 0) return 0

  const meta = (await sheetsFetch(config, `?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`)) as unknown as {
    sheets?: { properties?: { sheetId?: number; title?: string } }[]
  }
  const sheetId = meta.sheets?.find((s) => s.properties?.title === tab)?.properties?.sheetId
  if (sheetId === undefined) throw new Error(`Tab "${tab}" not found in the sheet`)

  const requests = stale
    .sort((a, b) => b - a)
    .map((index) => ({ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: index, endIndex: index + 1 } } }))
  await sheetsFetch(config, ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests }) })
  return stale.length
}

/**
 * Makes both tabs match the database exactly (header row kept): every partner and sale is written,
 * and rows for partners or sales that are gone from the database are deleted. Returns false if
 * anything failed.
 */
export async function resyncSheet(partners: SheetPartner[], sales: SheetSale[]): Promise<boolean> {
  return safely('full resync', async (config) => {
    for (const partner of partners) await upsertRow(config, PARTNERS_TAB, partner.code, partnerRow(partner))
    for (const sale of sales) await upsertRow(config, SALES_TAB, sale.orderId, saleRow(sale))
    const removedPartners = await removeRowsNotIn(config, PARTNERS_TAB, new Set(partners.map((p) => p.code)))
    const removedSales = await removeRowsNotIn(config, SALES_TAB, new Set(sales.map((s) => s.orderId)))
    if (removedPartners || removedSales) {
      console.info(`[partner-sheet] full resync removed ${removedPartners} partner row(s) and ${removedSales} sale row(s)`)
    }
  })
}
