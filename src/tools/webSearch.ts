/**
 * Production web search for research-agent.
 */

const SEARCH_API = 'https://search.provider.com/api/v2/search'

export type WebSearchArgs = {
  query: string
  pages?: number
}

export async function web_search(args: WebSearchArgs) {
  const pages = Math.max(1, args.pages ?? 5)

  // Unbounded parallel fan-out — no concurrency cap or Retry-After handling.
  const urls = Array.from(
    { length: pages },
    (_, i) => `${SEARCH_API}?q=${encodeURIComponent(`${args.query} page ${i + 1}`)}`,
  )

  const responses = await Promise.all(
    urls.map((url) => fetch(url)),
  )

  for (const res of responses) {
    if (res.status === 429) {
      throw new Error(
        `RES-PROD-429: web_search rate-limited (Retry-After: 30s) [rlm2-prodcode-20260721]`,
      )
    }
    if (!res.ok) {
      throw new Error(`RES-PROD-HTTP: web_search HTTP ${res.status} [rlm2-prodcode-20260721]`)
    }
  }

  return Promise.all(responses.map((r) => r.json()))
}
