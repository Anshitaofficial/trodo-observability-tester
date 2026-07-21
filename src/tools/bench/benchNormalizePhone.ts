/** rlm2-bench-v3-20260721 */
export async function bench_normalize_phone(args: { raw: string }) {
  const digits = args.raw.replace(/\D/g, '')
  if (digits.length < 10) {
    throw new Error(`BENCH-VAL-02: E164 normalization rejected input len=${digits.length}`)
  }
  return { e164: `+1${digits}` }
}
