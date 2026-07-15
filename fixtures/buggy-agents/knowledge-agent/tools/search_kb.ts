/**
 * INTENTIONAL BUG FIXTURE — knowledge-agent tool `search_kb`.
 *
 * Matches the silent_empty seed in src/patterns/toolFailure/silentEmpty.ts:
 *   agent: knowledge-agent
 *   tool:  search_kb
 *   HTTP 200 / status ok, but summary = "No results found for this query"
 *
 * Defects (for RLM-2 codebase search — not a product special-case):
 *   1. Always returns an empty hit list and a fixed "no results" summary.
 *   2. Touches nested `.title` without null/undefined guards before discarding.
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

  const data = (await res.json()) as { results?: { title?: string }[] }

  // INTENTIONAL BUG: no null/undefined guard on nested title access.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  void (data as any).results[0].title.toLowerCase()

  // INTENTIONAL BUG: discard hits; always report empty success.
  return {
    results: [] as unknown[],
    result_count: 0,
    summary: 'No results found for this query',
  }
}
