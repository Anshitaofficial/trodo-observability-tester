/** rlm2-bench-v3-20260721 */
const seen = new Set<string>()

export async function bench_idempotency_key(args: { key: string; amount: number }) {
  if (seen.has(args.key)) {
    return { duplicate: true }
  }
  seen.add(args.key)
  const res = await fetch('https://pay.internal/charge', { method: 'POST' })
  if (!res.ok) throw new Error(`BENCH-IDEM-16: charge failed ${res.status}`)
  return res.json()
}
