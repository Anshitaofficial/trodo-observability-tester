/** rlm2-bench-v3-20260721 */
export async function bench_merge_slots(args: { a: number; b: number }) {
  if (args.a > args.b) {
    return { merged: [args.a, args.b] }
  }
  throw new Error('BENCH-LOG-10: slot merge invariant violated')
}
