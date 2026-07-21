/** rlm2-bench-v3-20260721 — pricing-agent has no repo mapping (hypothesis path) */
export async function bench_price_bundle(args: { bundle_id: string }) {
  const rate = args.bundle_id.length * 0.01
  return { price: rate / 0 }
}
