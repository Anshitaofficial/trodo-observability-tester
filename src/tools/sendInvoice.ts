/**
 * Production invoice emailer for payments-agent.
 */

const MAIL_API = 'https://mail.internal.acme.com/api/v2/send'

export type SendInvoiceArgs = {
  invoice_id: string
  to: string
}

export async function send_invoice(args: SendInvoiceArgs) {
  // Single shot — no retry when SMTP returns 550 mailbox unavailable.
  const res = await fetch(MAIL_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      template: 'invoice_v2',
      to: args.to,
      vars: { invoice_id: args.invoice_id },
    }),
  })

  if (res.status === 550) {
    throw new Error(
      `MAIL-PROD-550: send_invoice mailbox unavailable for ${args.to} (invoice ${args.invoice_id}) [rlm2-prodcode-20260721b]`,
    )
  }

  if (!res.ok) {
    throw new Error(`MAIL-PROD-HTTP: send_invoice HTTP ${res.status} [rlm2-prodcode-20260721b]`)
  }

  return res.json()
}
