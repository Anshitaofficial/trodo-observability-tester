/** rlm2-bench-v3-20260721 — mapped agent uses different tool for stress */
export async function bench_sync_catalog(args: { sku: string }) {
  const res = await fetch(`https://catalog.internal/items/${args.sku}`, {
    signal: undefined,
  })
  if (!res.ok) throw new Error(`BENCH-CAT-23: catalog sync HTTP ${res.status}`)
  return res.json()
}
