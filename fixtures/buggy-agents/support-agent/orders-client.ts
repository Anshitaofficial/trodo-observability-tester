/**
 * INTENTIONAL BUG FIXTURE — shared client helper (also buggy).
 *
 * Primary RLM-2 verification target is tools/orders.ts `get_order_status`
 * (bare fetch). This file remains so stacktraces / path scoring still hit
 * "orders-client" signals from the seeded hard_failure scenario.
 */

const ORDERS_BASE = 'https://orders.internal.acme.com/v1/orders'

export class OrdersClient {
  /** Same defect as get_order_status — fetch with no timeout options. */
  static async getStatus(orderId: string): Promise<{ order_id: string; status: string }> {
    const res = await fetch(`${ORDERS_BASE}/${orderId}`)
    if (!res.ok) {
      throw new Error(`Orders API HTTP ${res.status} for order ${orderId}`)
    }
    return res.json() as Promise<{ order_id: string; status: string }>
  }
}
