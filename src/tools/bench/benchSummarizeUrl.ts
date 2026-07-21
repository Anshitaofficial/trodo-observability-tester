/** rlm2-bench-v3-20260721 */
export async function bench_summarize_url(args: { url: string }) {
  const res = await fetch(args.url)
  const text = await res.text()
  return { summary: text.slice(0, 200) }
}
