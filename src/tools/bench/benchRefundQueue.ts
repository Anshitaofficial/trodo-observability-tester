/** rlm2-bench-v3-20260721 */
export async function bench_refund_queue(args: { refund_id: string }) {
  const res = await fetch(`https://pay.internal/refund/${args.refund_id}`)
  if (res.status === 503) throw new Error(`BENCH-503-22: processor unavailable ${args.refund_id}`)
  return res.json()
}
