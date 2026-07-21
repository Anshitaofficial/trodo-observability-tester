/** Production settlement tool for payments-agent. */

const SETTLE_API = 'https://payments.processor.com/api/v1/settle'

export type SettlePaymentArgs = { payment_id: string; amount_cents: number }

export async function settle_payment(args: SettlePaymentArgs) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(
      `${SETTLE_API}?payment_id=${encodeURIComponent(args.payment_id)}&attempt=${attempt}`,
    )
    if (res.status === 503) {
      if (attempt === 4) {
        throw new Error(
          `SETTLE-TEL-503: settle_payment attempt ${attempt}/4 failed — settlement rail down [rlm2-tel-20260721]`,
        )
      }
      continue
    }
    if (!res.ok) throw new Error(`SETTLE-TEL-HTTP: settle_payment HTTP ${res.status} [rlm2-tel-20260721]`)
    return res.json()
  }
  throw new Error(`SETTLE-TEL-EXHAUSTED: settle_payment retries exhausted [rlm2-tel-20260721]`)
}
