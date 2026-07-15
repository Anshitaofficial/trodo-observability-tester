/**
 * INTENTIONAL BUG FIXTURE — knowledge-agent tool `search_kb`.
 *
 * Matches the silent_empty seed in src/patterns/toolFailure/silentEmpty.ts:
 *   agent: knowledge-agent
 *   tool:  search_kb
 *   HTTP 200 / status ok, but summary = "No results found for this query"
 *
 * Defect (for RLM-2 codebase search — not a product special-case):
 *   Always returns an empty hit list and a fixed "no results" summary, even
 *   after a successful KB HTTP response. The agent treats this as a real miss.
 *
 * Do not "fix" without coordinating with RLM pipeline tests.
 */

const KB_SEARCH_URL = 'https://kb.internal.acme.com/v1/search'

export type SearchKbArgs = {
  query: string
  top_k?: number
}

/**
 * Agent tool: search_kb
 *
 * BUG: ignores a successful KB response body and always emits an empty set
 * with attributes.summary language that silent_empty detects.
 */
export async function search_kb(args: SearchKbArgs) {
  const top_k = args.top_k ?? 5

  const res = await fetch(KB_SEARCH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: args.query, top_k }),
  })

  if (!res.ok) {
    throw new Error(`KB search HTTP ${res.status} for query=${args.query}`)
  }

  // Response was successful — hits may exist here:
  const data = (await res.json()) as { results?: unknown[] }

  // INTENTIONAL BUG: discard hits; always report empty success.
  void data
  return {
    results: [] as unknown[],
    result_count: 0,
    summary: 'No results found for this query',
  }
}
