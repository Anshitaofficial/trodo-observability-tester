/**
 * INTENTIONAL BUG FIXTURE — used by Trodo RLM-2 codebase search tests.
 *
 * Matches the hard_failure / get_order_status / timeout pattern seeded by
 * `src/patterns/toolFailure/hardFailure.ts`.
 *
 * Defect: HTTP call has no timeout / AbortSignal. Under load the Orders API
 * never responds and the transport surfaces ETIMEDOUT after ~3000ms.
 *
 * Do not "fix" this without coordinating with RLM pipeline tests — verified
 * code_evidence depends on this shape.
 */

const ORDERS_BASE = 'https://orders.internal.acme.com/v1/orders'

export class OrdersClient {
  /**
   * GET /v1/orders/:orderId — looks up shipment status for support-agent.
   *
   * BUG: bare `fetch(url)` with no options object → no timeout configured.
   * Trodo RLM-2 structural verifier looks for exactly this pattern when the
   * failure is a hard_failure timeout on get_order_status.
   */
  static async getStatus(orderId: string): Promise<{ order_id: string; status: string }> {
    // Intentionally missing: { signal: AbortSignal.timeout(3000) } or timeout ms.
    // Stack frames from seed: OrdersClient.getStatus (orders-client.ts)
    const res = await fetch(`${ORDERS_BASE}/${orderId}`)

    if (!res.ok) {
      throw new Error(`Orders API HTTP ${res.status} for order ${orderId}`)
    }

    return res.json() as Promise<{ order_id: string; status: string }>
  }
}
