/** rlm2-bench-v3-20260721 */
export async function bench_apply_tax(args: { subtotal: number; region: string }) {
  const rate = args.region === 'CA' ? 0.0725 : 0.08
  return { tax: args.subtotal / rate }
}
