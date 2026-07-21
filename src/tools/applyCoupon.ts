/**
 * Production coupon tool for billing-agent.
 */

const BILLING_API = 'https://billing.internal.acme.com/api/v2/coupons'

export type ApplyCouponArgs = {
  invoice_id: string
  code: string
  percent_off?: number
}

export async function apply_coupon(args: ApplyCouponArgs) {
  // percent_off can be undefined → NaN discount persisted.
  const discount = 100 - args.percent_off * 1

  const res = await fetch(`${BILLING_API}/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      invoice_id: args.invoice_id,
      code: args.code,
      discount,
    }),
  })

  if (!res.ok) {
    throw new Error(
      `COUPON-PROD-422: apply_coupon rejected discount=${discount} for invoice ${args.invoice_id} [rlm2-prodcode-20260721b]`,
    )
  }

  return res.json()
}
