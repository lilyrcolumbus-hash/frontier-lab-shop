import { Resend } from 'resend'
import { getSiteUrl } from '@/lib/site-url'

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * The welcome email with the person's 10% first-order code. Sent from the store sender
 * (RESEND_FROM_EMAIL, the same one as order emails). Returns false instead of throwing:
 * signing up must not fail because an email could not go out.
 */
export async function sendWelcomeCode(input: { to: string; code: string; locale: 'en' | 'es' }) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM_EMAIL
  if (!apiKey || !from) {
    console.warn('[welcome-email] Email is not configured (RESEND_API_KEY / RESEND_FROM_EMAIL)')
    return false
  }

  const site = await getSiteUrl()
  const shopUrl = input.locale === 'es' ? `${site}/es/shop` : `${site}/shop`
  const es = input.locale === 'es'

  const subject = es ? 'Tu código de 10% de bienvenida de Frontier Lab' : 'Your 10% welcome code from Frontier Lab'
  const lines = es
    ? [
        'Hola,',
        '',
        'Gracias por unirte a la comunidad de micología de Frontier Lab.',
        `Este es tu código de 10% de descuento en tu primer pedido: ${input.code}`,
        '',
        'Escríbelo en el campo "Promo code" de la página de pago. El código funciona una sola vez.',
        `Tienda: ${shopUrl}`,
        '',
        'Frontier Lab',
      ]
    : [
        'Hi,',
        '',
        'Thanks for joining the Frontier Lab mycology community.',
        `Here is your code for 10% off your first order: ${input.code}`,
        '',
        'Enter it in the "Promo code" field on the checkout page. The code works one time.',
        `Shop: ${shopUrl}`,
        '',
        'Frontier Lab',
      ]
  const text = lines.join('\n')
  const html = es
    ? `<p>Hola,</p>
<p>Gracias por unirte a la comunidad de micología de Frontier Lab.</p>
<p>Este es tu código de <strong>10% de descuento</strong> en tu primer pedido:</p>
<p style="font-size:22px;font-family:monospace;letter-spacing:2px"><strong>${escapeHtml(input.code)}</strong></p>
<p>Escríbelo en el campo "Promo code" de la página de pago. El código funciona una sola vez.</p>
<p><a href="${escapeHtml(shopUrl)}">Ir a la tienda</a></p>
<p>Frontier Lab</p>`
    : `<p>Hi,</p>
<p>Thanks for joining the Frontier Lab mycology community.</p>
<p>Here is your code for <strong>10% off your first order</strong>:</p>
<p style="font-size:22px;font-family:monospace;letter-spacing:2px"><strong>${escapeHtml(input.code)}</strong></p>
<p>Enter it in the "Promo code" field on the checkout page. The code works one time.</p>
<p><a href="${escapeHtml(shopUrl)}">Visit the shop</a></p>
<p>Frontier Lab</p>`

  try {
    const { error } = await new Resend(apiKey).emails.send({ from, to: input.to, subject, text, html })
    if (error) {
      console.error('[welcome-email] Resend rejected the message', error)
      return false
    }
    return true
  } catch (err) {
    console.error('[welcome-email] send failed', err)
    return false
  }
}
