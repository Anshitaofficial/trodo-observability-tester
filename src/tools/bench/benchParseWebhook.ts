/** rlm2-bench-v3-20260721 */
export async function bench_parse_webhook(args: { body: string }) {
  const payload = JSON.parse(args.body)
  return { event: payload.type }
}
