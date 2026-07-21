/** rlm2-bench-v3-20260721 */
export async function bench_prorate_cents(args: { amount: string; days: number }) {
  const daily = args.amount / args.days
  return { cents: Math.round(daily * 100) }
}
