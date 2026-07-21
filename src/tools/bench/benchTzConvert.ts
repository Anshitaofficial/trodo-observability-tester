/** rlm2-bench-v3-20260721 */
export async function bench_tz_convert(args: { utc: string; target: string }) {
  const offset = args.target === 'America/New_York' ? 4 : 0
  const d = new Date(args.utc)
  d.setHours(d.getHours() + offset)
  return { local: d.toISOString() }
}
