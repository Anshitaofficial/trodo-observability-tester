/**
 * INTENTIONAL BUG FIXTURE — payments-agent tool `charge_card`.
 *
 * Matches retry_exhaustion seed (src/patterns/toolFailure/retryExhaustion.ts):
 *   agent: payments-agent
 *   tool:  charge_card
 *   4× HTTP 503 then give up
 *
 * Defects (for RLM-2 codebase search):
 *   1. Blind retries on 503 with no backoff.
 *   2. Bare `fetch(url)` each attempt — no options / AbortSignal (timeout structural).
 *   3. No try/catch around the loop.
 */

const CHARGES_URL = 'https://payments.processor.com/v1/charges'

export type ChargeCardArgs = {
  invoice_id: string
  amount_cents: number
  currency: string
}

/**
 * Agent tool: charge_card
 *
 * BUG: blind retry budget with bare fetch → hang/timeout + exhausted retries.
 */
export async function charge_card(args: ChargeCardArgs) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    // INTENTIONAL BUG: no second-arg options (no AbortSignal.timeout / backoff).
    const url =
      `${CHARGES_URL}`
      + `?invoice_id=${encodeURIComponent(args.invoice_id)}`
      + `&amount=${args.amount_cents}`
      + `&currency=${encodeURIComponent(args.currency)}`
      + `&attempt=${attempt}`

    const res = await fetch(url)

    if (res.status === 503) {
      if (attempt === 4) {
        throw new Error(
          `charge_card attempt ${attempt}/4 failed: 503 Service Unavailable`,
        )
      }
      continue
    }

    if (!res.ok) {
      throw new Error(`charge_card HTTP ${res.status}`)
    }

    return res.json()
  }

  throw new Error('charge_card retries exhausted')
}
