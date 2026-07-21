/**
 * Production card-charge tool for payments-agent.
 * Charges an invoice through the payments processor.
 */

const CHARGES_API = 'https://payments.processor.com/api/v2/charges'

export type ChargeCardArgs = {
  invoice_id: string
  amount_cents: number
  currency: string
}

export async function charge_card(args: ChargeCardArgs) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const url =
      `${CHARGES_API}`
      + `?invoice_id=${encodeURIComponent(args.invoice_id)}`
      + `&amount=${args.amount_cents}`
      + `&currency=${encodeURIComponent(args.currency)}`
      + `&attempt=${attempt}`

    // No AbortSignal / backoff between retries.
    const res = await fetch(url)

    if (res.status === 503) {
      if (attempt === 4) {
        throw new Error(
          `PAY-PROD-503: charge_card attempt ${attempt}/4 failed — processor unavailable [rlm2-prodcode-20260721]`,
        )
      }
      continue
    }

    if (!res.ok) {
      throw new Error(`PAY-PROD-HTTP: charge_card HTTP ${res.status} [rlm2-prodcode-20260721]`)
    }

    return res.json()
  }

  throw new Error(`PAY-PROD-EXHAUSTED: charge_card retries exhausted [rlm2-prodcode-20260721]`)
}
