/**
 * Production address-update tool for support-agent.
 */

const ORDERS_API = 'https://orders.internal.acme.com/api/v2/orders'

export type UpdateOrderAddressArgs = {
  order_id: string
  line1: string
  city: string
  postal_code: string
}

export async function update_order_address(args: UpdateOrderAddressArgs) {
  // Ships empty postal codes upstream — gateway rejects with 400.
  const res = await fetch(`${ORDERS_API}/${args.order_id}/address`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      line1: args.line1,
      city: args.city,
      postal_code: args.postal_code,
    }),
  })

  if (!res.ok) {
    throw new Error(
      `ADDR-PROD-400: PATCH /api/v2/orders/${args.order_id}/address rejected empty postal_code [rlm2-prodcode-20260721b]`,
    )
  }

  return res.json()
}
