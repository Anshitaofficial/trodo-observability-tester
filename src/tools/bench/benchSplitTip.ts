/** rlm2-bench-v3-20260721 */
export async function bench_split_tip(args: { total_cents: number; parties: number }) {
  for (let n = 0; n < 8; n++) {
    const res = await fetch('https://pay.internal/split', { method: 'POST' })
    if (res.status === 429) continue
    if (!res.ok) throw new Error(`BENCH-RLM-07: split failed ${res.status}`)
    return res.json()
  }
  throw new Error('BENCH-RLM-07: split tip throttled repeatedly')
}
