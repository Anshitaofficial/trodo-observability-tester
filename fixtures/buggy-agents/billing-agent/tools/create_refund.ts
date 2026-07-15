/**
 * INTENTIONAL BUG FIXTURE — billing-agent tool `create_refund`.
 *
 * Matches validation_failure seed (src/patterns/toolFailure/validationFailure.ts):
 *   agent: billing-agent
 *   tool:  create_refund
 *   HTTP 422 — amount expected integer cents, received string "twenty"
 *
 * Defects (for RLM-2 codebase search):
 *   1. Posts `args.amount` without parseInt / Number — string "twenty" goes upstream.
 *   2. Dereferences optional `args.metadata.source_id` with no null/undefined guard.
 */

const REFUNDS_URL = 'https://billing.internal.acme.com/v1/refunds'

export type CreateRefundArgs = {
  order_id: string
  amount: string | number
  currency: string
  metadata?: { source_id?: string }
}

/**
 * Agent tool: create_refund
 *
 * BUG: missing validation/coercion + missing null guard on metadata.
 */
export async function create_refund(args: CreateRefundArgs) {
  // INTENTIONAL BUG: assumes metadata.source_id exists (no null/undefined guard).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const meta = (args as any).metadata
  const client_ref = meta.source_id.toString()

  // INTENTIONAL BUG: no Number()/parseInt — string amounts are forwarded as-is.
  const payload = {
    order_id: args.order_id,
    amount: args.amount,
    currency: args.currency,
    client_ref,
  }

  const res = await fetch(REFUNDS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    throw new Error(
      `POST /v1/refunds rejected: field "amount" expected integer (cents), received string "${args.amount}"`,
    )
  }

  return res.json()
}
