/** rlm2-bench-v3-20260721 */
export async function bench_fetch_embedding(args: { text: string }) {
  const res = await fetch('https://embed.internal/v1', {
    method: 'POST',
    headers: { Authorization: 'Bearer stale-static-key' },
    body: JSON.stringify({ text: args.text }),
  })
  if (res.status === 401) throw new Error('BENCH-AUTH-09: embedding gateway rejected credentials')
  return res.json()
}
