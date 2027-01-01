import { Resend } from 'resend'
import { PARTNER_REAPPLY_DAYS } from '@/lib/partners'

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Sends one plain message through Resend. Returns instead of throwing: signing up must not fail on email. */
async function send(to: string, subject: string, text: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY
  // Partner emails can have their own sender (e.g. partners@). If it is not set, they use the store sender.
  const from = process.env.RESEND_PARTNERS_FROM_EMAIL || process.env.RESEND_FROM_EMAIL
  if (!apiKey || !from) {
    console.warn('[partner-email] Email is not configured (RESEND_API_KEY / RESEND_PARTNERS_FROM_EMAIL or RESEND_FROM_EMAIL)')
    return false
  }
  try {
    const { error } = await new Resend(apiKey).emails.send({ from, to, subject, text, html })
    if (error) {
      console.error('[partner-email] Resend rejected the message', error)
      return false
    }
    return true
  } catch (err) {
    console.error('[partner-email] send failed', err)
    return false
  }
}

export function sendPartnerWelcome(input: {
  to: string
  name: string
  code: string
  commissionPercent: number
  referralLink: string
  dashboardLink: string
}) {
  const subject = 'Your Frontier Lab partner link'
  const text = [
    `Hi ${input.name},`,
    '',
    `Welcome to the Frontier Lab partner program. You earn ${input.commissionPercent}% of the order subtotal on every sale that comes through your link.`,
    '',
    `Your referral link: ${input.referralLink}`,
    `Your private dashboard (keep it to yourself): ${input.dashboardLink}`,
    '',
    'This one link works for every product. Whatever your visitors buy in our shop counts for you.',
    'Commissions are paid by hand, using the payout details you gave us.',
    '',
    'Frontier Lab',
  ].join('\n')
  const html = `<p>Hi ${escapeHtml(input.name)},</p>
<p>Welcome to the Frontier Lab partner program. You earn <strong>${input.commissionPercent}%</strong> of the order subtotal on every sale that comes through your link.</p>
<p><strong>Your referral link:</strong><br><a href="${escapeHtml(input.referralLink)}">${escapeHtml(input.referralLink)}</a></p>
<p><strong>Your private dashboard</strong> (keep it to yourself):<br><a href="${escapeHtml(input.dashboardLink)}">${escapeHtml(input.dashboardLink)}</a></p>
<p>This one link works for every product. Whatever your visitors buy in our shop counts for you.<br>Commissions are paid by hand, using the payout details you gave us.</p>
<p>Frontier Lab</p>`
  return send(input.to, subject, text, html)
}

export function sendNewPartnerAlert(input: { to: string; name: string; email: string; profileUrl: string; sampleProduct?: string }) {
  const sample = input.sampleProduct ? ` They also asked for a FREE SAMPLE (not charged) of: ${input.sampleProduct}.` : ''
  const text = `New partner application: ${input.name} <${input.email}>. Profile: ${input.profileUrl}.${sample} Approve or reject it in /admin/partners. They were told to expect an answer within 1 to 2 business days.`
  return send(input.to, `New partner application: ${input.name}`, text, `<p>${escapeHtml(text)}</p>`)
}

/** Sent right after the form: confirms receipt and sets the expectation of an answer within 1 to 2 business days. */
export function sendPartnerReceived(input: { to: string; name: string }) {
  const subject = 'We got your Frontier Lab partner application'
  const text = [
    `Hi ${input.name},`,
    '',
    'Thanks for applying to the Frontier Lab partner program. We review every application ourselves.',
    'You will hear from us within 1 to 2 business days. If you are approved, that email will have your personal link and your private dashboard, so you can start sharing right away.',
    '',
    'You do not need to do anything else.',
    '',
    'Frontier Lab',
  ].join('\n')
  const html = `<p>Hi ${escapeHtml(input.name)},</p>
<p>Thanks for applying to the Frontier Lab partner program. We review every application ourselves.</p>
<p>You will hear from us <strong>within 1 to 2 business days</strong>. If you are approved, that email will have your personal link and your private dashboard, so you can start sharing right away.</p>
<p>You do not need to do anything else.</p>
<p>Frontier Lab</p>`
  return send(input.to, subject, text, html)
}

export function sendPartnerRejected(input: { to: string; name: string }) {
  const subject = 'About your Frontier Lab partner application'
  const text = [
    `Hi ${input.name},`,
    '',
    'Thank you for your interest in the Frontier Lab partner program. We are not able to approve your application right now.',
    `You are welcome to apply again in ${PARTNER_REAPPLY_DAYS} days.`,
    '',
    'Frontier Lab',
  ].join('\n')
  const html = `<p>Hi ${escapeHtml(input.name)},</p>
<p>Thank you for your interest in the Frontier Lab partner program. We are not able to approve your application right now.</p>
<p>You are welcome to apply again in ${PARTNER_REAPPLY_DAYS} days.</p>
<p>Frontier Lab</p>`
  return send(input.to, subject, text, html)
}

// Dates in partner emails read like "February 5, 2027" (New York time, where the store is run).
const longDay = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

/** The sales-minimum warning: the partner has one more month before the link is turned off. */
export function sendPartnerMinimumWarning(input: {
  to: string
  name: string
  salesCount: number
  minSales: number
  windowMonths: number
  deadline: Date
  dashboardLink: string
}) {
  const subject = 'Your Frontier Lab partner link: one more month'
  const orders = `${input.salesCount} referred ${input.salesCount === 1 ? 'order' : 'orders'}`
  const text = [
    `Hi ${input.name},`,
    '',
    'Thank you for being a Frontier Lab partner.',
    `Our program terms ask for at least ${input.minSales} referred orders every ${input.windowMonths} months. In the last ${input.windowMonths} months, your link brought ${orders}. Refunded or cancelled orders do not count.`,
    '',
    `You have one more month, until ${longDay(input.deadline)}. If your link reaches ${input.minSales} orders in the last ${input.windowMonths} months by then, nothing changes. If not, your link will be turned off on that day.`,
    '',
    `Your private dashboard: ${input.dashboardLink}`,
    '',
    'Frontier Lab',
  ].join('\n')
  const html = `<p>Hi ${escapeHtml(input.name)},</p>
<p>Thank you for being a Frontier Lab partner.</p>
<p>Our program terms ask for at least ${input.minSales} referred orders every ${input.windowMonths} months. In the last ${input.windowMonths} months, your link brought <strong>${orders}</strong>. Refunded or cancelled orders do not count.</p>
<p>You have <strong>one more month, until ${longDay(input.deadline)}</strong>. If your link reaches ${input.minSales} orders in the last ${input.windowMonths} months by then, nothing changes. If not, your link will be turned off on that day.</p>
<p><strong>Your private dashboard:</strong><br><a href="${escapeHtml(input.dashboardLink)}">${escapeHtml(input.dashboardLink)}</a></p>
<p>Frontier Lab</p>`
  return send(input.to, subject, text, html)
}

/** Sent when the daily job turns a link off for missing the sales minimum. */
export function sendPartnerLinkTurnedOff(input: {
  to: string
  name: string
  salesCount: number
  minSales: number
  windowMonths: number
  warnedAt: Date
  dashboardLink: string
}) {
  const subject = 'Your Frontier Lab partner link is turned off'
  const orders = `${input.salesCount} referred ${input.salesCount === 1 ? 'order' : 'orders'}`
  const text = [
    `Hi ${input.name},`,
    '',
    `We wrote to you on ${longDay(input.warnedAt)} about the partner sales minimum. Your link still has ${orders} in the last ${input.windowMonths} months, under the ${input.minSales} the program terms ask for, so we turned it off today.`,
    '',
    'New visits through your link no longer count as sales for you. Your dashboard still shows your past sales and commissions.',
    '',
    `Your private dashboard: ${input.dashboardLink}`,
    '',
    'Thank you for sharing Frontier Lab.',
    '',
    'Frontier Lab',
  ].join('\n')
  const html = `<p>Hi ${escapeHtml(input.name)},</p>
<p>We wrote to you on ${longDay(input.warnedAt)} about the partner sales minimum. Your link still has <strong>${orders}</strong> in the last ${input.windowMonths} months, under the ${input.minSales} the program terms ask for, so we turned it off today.</p>
<p>New visits through your link no longer count as sales for you. Your dashboard still shows your past sales and commissions.</p>
<p><strong>Your private dashboard:</strong><br><a href="${escapeHtml(input.dashboardLink)}">${escapeHtml(input.dashboardLink)}</a></p>
<p>Thank you for sharing Frontier Lab.</p>
<p>Frontier Lab</p>`
  return send(input.to, subject, text, html)
}
