import { Resend } from 'resend'

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Sends one plain message through Resend. Returns instead of throwing: signing up must not fail on email. */
async function send(to: string, subject: string, text: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM_EMAIL
  if (!apiKey || !from) {
    console.warn('[partner-email] Email is not configured (RESEND_API_KEY / RESEND_FROM_EMAIL)')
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
    'Any page of our shop works: open the dashboard to build a link to a specific product.',
    'Commissions are paid by hand, using the payout details you gave us.',
    '',
    'Frontier Lab',
  ].join('\n')
  const html = `<p>Hi ${escapeHtml(input.name)},</p>
<p>Welcome to the Frontier Lab partner program. You earn <strong>${input.commissionPercent}%</strong> of the order subtotal on every sale that comes through your link.</p>
<p><strong>Your referral link:</strong><br><a href="${escapeHtml(input.referralLink)}">${escapeHtml(input.referralLink)}</a></p>
<p><strong>Your private dashboard</strong> (keep it to yourself):<br><a href="${escapeHtml(input.dashboardLink)}">${escapeHtml(input.dashboardLink)}</a></p>
<p>Any page of our shop works: open the dashboard to build a link to a specific product.<br>Commissions are paid by hand, using the payout details you gave us.</p>
<p>Frontier Lab</p>`
  return send(input.to, subject, text, html)
}

export function sendNewPartnerAlert(input: { to: string; name: string; email: string; code: string; sampleProduct?: string }) {
  const sample = input.sampleProduct ? ` They asked for a FREE SAMPLE (not charged) of: ${input.sampleProduct}. Approve or reject it in /admin/partners.` : ''
  const text = `New partner signed up: ${input.name} <${input.email}>, code ${input.code}. See /admin/partners.${sample}`
  return send(input.to, `New partner: ${input.name}`, text, `<p>${escapeHtml(text)}</p>`)
}
