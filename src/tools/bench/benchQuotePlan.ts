/** rlm2-bench-v3-20260721 */
export async function bench_quote_plan(args: { sku: string }) {
  const res = await fetch(`https://billing.internal/plans/${args.sku}`)
  if (!res.ok) throw new Error(`BENCH-HTTP-03: plan catalog returned ${res.status}`)
  return res.json()
}
