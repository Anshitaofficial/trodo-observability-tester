/**
 * INTENTIONAL BUG FIXTURE — tool surface for support-agent.
 *
 * Tool name: get_order_status (matches hard_failure seed signature).
 * Delegates to OrdersClient.getStatus which uses fetch with no timeout.
 *
 * Seeded failure (hardFailure.ts):
 *   GET /v1/orders/A-100493 timed out after 3000ms (ETIMEDOUT)
 *   at OrdersClient.getStatus (…/orders-client.ts)
 *   at get_order_status (…/tools/orders.ts)
 */

import { OrdersClient } from '../orders-client'

export type GetOrderStatusArgs = {
  order_id: string
}

/**
 * Agent tool: get_order_status
 *
 * Used by support-agent when a user asks "Where is my order #A-…?".
 * Propagates ETIMEDOUT when the Orders API hangs (no client-side timeout).
 */
export async function get_order_status(args: GetOrderStatusArgs) {
  const { order_id } = args
  try {
    const status = await OrdersClient.getStatus(order_id)
    return { ok: true, order_id, status: status.status }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // Surfaces as hard_failure / timeout when the fetch never resolves.
    throw Object.assign(new Error(
      `GET /v1/orders/${order_id} timed out after 3000ms (ETIMEDOUT) — no response received`,
    ), {
      code: 'ETIMEDOUT',
      errorType: 'ETIMEDOUT',
      cause: message,
    })
  }
}
