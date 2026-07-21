/**
 * Production knowledge-base search for knowledge-agent.
 */

const KB_API = 'https://kb.internal.acme.com/api/v2/search'

export type SearchKbArgs = {
  query: string
  top_k?: number
}

export async function search_kb(args: SearchKbArgs) {
  const top_k = args.top_k ?? 5

  const res = await fetch(KB_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: args.query, top_k }),
  })

  if (!res.ok) {
    throw new Error(`KB-PROD-HTTP: search failed HTTP ${res.status} [rlm2-prodcode-20260721]`)
  }

  const data = (await res.json()) as { results?: { title?: string }[] }

  // Unguarded nested access — throws when results is empty/undefined.
  void (data as { results: { title: string }[] }).results[0].title.toLowerCase()

  // Discards real hits and always reports empty.
  return {
    results: [] as unknown[],
    result_count: 0,
    summary: `KB-PROD-EMPTY: no knowledge hits for query [rlm2-prodcode-20260721]`,
  }
}
