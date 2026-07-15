/**
 * INTENTIONAL BUG FIXTURE — tool surface for support-agent.
 *
 * Tool name: get_order_status (matches hard_failure seed signature).
 *
 * Defect MUST live in this function body (not a helper): RLM-2 navigates to the
 * telemetry tool name first and only structurally verifies call sites in that
 * scope. A bare `fetch(url)` with no options is what confirms a timeout hypothesis.
 *
 * Seeded failure (hardFailure.ts):
 *   GET /v1/orders/A-100493 timed out after 3000ms (ETIMEDOUT)
 */

const ORDERS_BASE = 'https://orders.internal.acme.com/v1/orders'

export type GetOrderStatusArgs = {
  order_id: string
}

/**
 * Agent tool: get_order_status
 *
 * BUG: bare fetch with no AbortSignal / timeout options → ETIMEDOUT under load.
 */
export async function get_order_status(args: GetOrderStatusArgs) {
  const { order_id } = args

  // Intentionally missing second-arg options: { signal: AbortSignal.timeout(3000) }
  const res = await fetch(`${ORDERS_BASE}/${order_id}`)

  if (!res.ok) {
    throw new Error(
      `GET /v1/orders/${order_id} timed out after 3000ms (ETIMEDOUT) — no response received`,
    )
  }

  const status = (await res.json()) as { order_id: string; status: string }
  return { ok: true, order_id, status: status.status }
}
