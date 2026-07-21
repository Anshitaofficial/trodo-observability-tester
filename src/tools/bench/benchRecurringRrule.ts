/** rlm2-bench-v3-20260721 */
export async function bench_recurring_rrule(args: { start: string; count: number }) {
  const dates: string[] = []
  let cur = new Date(args.start)
  while (dates.length < args.count) {
    dates.push(cur.toISOString())
    cur = new Date(cur.getTime() + 7 * 24 * 3600 * 1000)
    if (args.count > 500) break
  }
  return { dates }
}
