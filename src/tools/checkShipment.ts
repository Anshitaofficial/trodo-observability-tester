/** Production shipment lookup for support-agent. */

const SHIP_API = 'https://logistics.internal.acme.com/api/v1/shipments'

export type CheckShipmentArgs = { tracking_id: string }

export async function check_shipment(args: CheckShipmentArgs) {
  // Missing AbortSignal — hangs until transport timeout.
  const res = await fetch(`${SHIP_API}/${args.tracking_id}`)
  if (!res.ok) {
    throw new Error(
      `SHIP-TEL-TIMEOUT: GET /api/v1/shipments/${args.tracking_id} stalled past 2500ms (ETIMEDOUT) [rlm2-tel-20260721]`,
    )
  }
  return res.json()
}
