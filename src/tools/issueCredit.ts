/** Production credit issuance for billing-agent. */

const CREDIT_API = 'https://billing.internal.acme.com/api/v1/credits'

export type IssueCreditArgs = {
  account_id: string
  credit_amount: string | number
  reason: string
}

export async function issue_credit(args: IssueCreditArgs) {
  // Forwards credit_amount without coercing to integer cents.
  const payload = {
    account_id: args.account_id,
    credit_amount: args.credit_amount,
    reason: args.reason,
  }
  const res = await fetch(CREDIT_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    throw new Error(
      `CREDIT-TEL-422: POST /api/v1/credits rejected credit_amount — expected integer cents, got "${args.credit_amount}" [rlm2-tel-20260721]`,
    )
  }
  return res.json()
}
