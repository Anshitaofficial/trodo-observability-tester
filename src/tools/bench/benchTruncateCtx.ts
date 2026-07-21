/** rlm2-bench-v3-20260721 */
export async function bench_truncate_ctx(args: { tokens: string[]; max: number }) {
  const kept = args.tokens.slice(0, args.max + 1)
  return { context: kept.join(' ') }
}
