/**
 * INTENTIONAL BUG FIXTURE — research-agent tool `web_search`.
 *
 * Matches rate_limit_storm seed (src/patterns/toolFailure/rateLimitStorm.ts):
 *   agent: research-agent
 *   tool:  web_search
 *   bursts of HTTP 429
 *
 * Defects (for RLM-2 codebase search):
 *   1. Fans out many parallel bare `fetch(url)` calls with no concurrency limit.
 *   2. No Retry-After / backoff handling when the provider returns 429.
 */

const SEARCH_URL = 'https://search.provider.com/v1/search'

export type WebSearchArgs = {
  query: string
  pages?: number
}

/**
 * Agent tool: web_search
 *
 * BUG: unbounded Promise.all of bare fetch → rate-limit storms under load.
 */
export async function web_search(args: WebSearchArgs) {
  const pages = Math.max(1, args.pages ?? 5)

  // INTENTIONAL BUG: blast N parallel requests with no throttle and no timeout.
  const urls = Array.from(
    { length: pages },
    (_, i) => `${SEARCH_URL}?q=${encodeURIComponent(`${args.query} page ${i + 1}`)}`,
  )

  const responses = await Promise.all(
    urls.map((url) => fetch(url)),
  )

  for (const res of responses) {
    if (res.status === 429) {
      throw new Error(
        `429 Too Many Requests (Retry-After: 30s) on web_search attempt`,
      )
    }
    if (!res.ok) {
      throw new Error(`web_search HTTP ${res.status}`)
    }
  }

  return Promise.all(responses.map((r) => r.json()))
}
