/** Production multi-page crawl for research-agent. */

const CRAWL_API = 'https://crawl.provider.com/api/v1/fetch'

export type CrawlSourcesArgs = { topic: string; pages?: number }

export async function crawl_sources(args: CrawlSourcesArgs) {
  const pages = Math.max(1, args.pages ?? 6)
  const urls = Array.from(
    { length: pages },
    (_, i) => `${CRAWL_API}?topic=${encodeURIComponent(args.topic)}&page=${i + 1}`,
  )
  // Unbounded parallel fan-out.
  const responses = await Promise.all(urls.map((url) => fetch(url)))
  for (const res of responses) {
    if (res.status === 429) {
      throw new Error(
        `CRAWL-TEL-429: crawl_sources rate-limited (Retry-After: 45s) [rlm2-tel-20260721]`,
      )
    }
    if (!res.ok) throw new Error(`CRAWL-TEL-HTTP: crawl_sources HTTP ${res.status} [rlm2-tel-20260721]`)
  }
  return Promise.all(responses.map((r) => r.json()))
}
