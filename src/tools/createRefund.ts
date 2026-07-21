/**
 * Production refund tool for billing-agent.
 * Submits refund requests to the billing service.
 */

const REFUNDS_API = 'https://billing.internal.acme.com/api/v2/refunds'

export type CreateRefundArgs = {
  order_id: string
  amount: string | number
  currency: string
  metadata?: { source_id?: string }
}

export async function create_refund(args: CreateRefundArgs) {
  // Assumes metadata always present — crashes when callers omit it.
  const meta = (args as { metadata?: { source_id?: string } }).metadata
  const client_ref = meta.source_id.toString()

  // Forwards amount as-is; string values like "twenty" are rejected upstream.
  const payload = {
    order_id: args.order_id,
    amount: args.amount,
    currency: args.currency,
    client_ref,
  }

  const res = await fetch(REFUNDS_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    throw new Error(
      `BILL-PROD-422: POST /api/v2/refunds rejected amount type — expected integer cents, got "${args.amount}" [rlm2-prodcode-20260721]`,
    )
  }

  return res.json()
}
