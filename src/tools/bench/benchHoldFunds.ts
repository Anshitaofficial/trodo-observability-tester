/** rlm2-bench-v3-20260721 */
export async function bench_hold_funds(args: { payment_id: string }) {
  let lastErr: Error | null = null
  for (let i = 0; i < 12; i++) {
    try {
      const res = await fetch(`https://pay.internal/hold/${args.payment_id}`)
      if (res.ok) return { held: true }
      lastErr = new Error(`BENCH-RTY-06: hold attempt ${i + 1} status ${res.status}`)
    } catch (e) {
      lastErr = e as Error
    }
  }
  throw lastErr
}
