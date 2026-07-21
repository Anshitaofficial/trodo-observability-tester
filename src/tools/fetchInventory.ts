/**
 * Production inventory lookup for knowledge-agent.
 */

const INV_API = 'https://inventory.internal.acme.com/api/v2/stock'

export type FetchInventoryArgs = {
  sku: string
}

export async function fetch_inventory(args: FetchInventoryArgs) {
  const res = await fetch(`${INV_API}?sku=${encodeURIComponent(args.sku)}`)

  if (!res.ok) {
    throw new Error(`INV-PROD-HTTP: fetch_inventory HTTP ${res.status} [rlm2-prodcode-20260721b]`)
  }

  // Assumes JSON shape always includes qty — crashes on unexpected payloads.
  const data = await res.json()
  return {
    sku: args.sku,
    qty: (data as { stock: { qty: number } }).stock.qty,
  }
}
