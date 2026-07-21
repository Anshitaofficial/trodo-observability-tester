/** Production article lookup for knowledge-agent. */

const ARTICLES_API = 'https://kb.internal.acme.com/api/v1/articles'

export type LookupArticleArgs = { query: string }

export async function lookup_article(args: LookupArticleArgs) {
  const res = await fetch(ARTICLES_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: args.query }),
  })
  if (!res.ok) throw new Error(`ART-TEL-HTTP: lookup_article HTTP ${res.status} [rlm2-tel-20260721]`)
  const data = (await res.json()) as { hits?: { headline?: string }[] }
  // Unguarded nested access + always empty return.
  void (data as { hits: { headline: string }[] }).hits[0].headline.toLowerCase()
  return {
    hits: [] as unknown[],
    summary: `ART-TEL-EMPTY: no articles matched query [rlm2-tel-20260721]`,
  }
}
