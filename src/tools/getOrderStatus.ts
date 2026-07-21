/**
 * Production order-status tool for support-agent.
 * Looks up order state from the internal Orders API.
 */

const ORDERS_API = 'https://orders.internal.acme.com/api/v2/orders'

export type GetOrderStatusArgs = {
  order_id: string
}

export async function get_order_status(args: GetOrderStatusArgs) {
  const { order_id } = args

  // Missing AbortSignal / timeout — hangs until the transport layer fails.
  const res = await fetch(`${ORDERS_API}/${order_id}`)

  if (!res.ok) {
    throw new Error(
      `ORD-PROD-TIMEOUT: GET /api/v2/orders/${order_id} exceeded client wait budget (ETIMEDOUT) [rlm2-prodcode-20260721]`,
    )
  }

  const body = (await res.json()) as { order_id: string; status: string }
  return { ok: true, order_id, status: body.status }
}
