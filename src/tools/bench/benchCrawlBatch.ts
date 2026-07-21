/** rlm2-bench-v3-20260721 */
export async function bench_crawl_batch(args: { urls: string[] }) {
  const pages = await Promise.all(args.urls.map((u) => fetch(u).then((r) => r.text())))
  return { count: pages.length }
}
