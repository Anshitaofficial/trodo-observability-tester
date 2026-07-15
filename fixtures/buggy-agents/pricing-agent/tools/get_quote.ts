/**
 * INTENTIONAL BUG FIXTURE — pricing-agent tool `get_quote`.
 *
 * Matches latency_outlier seed (src/patterns/toolFailure/latencyOutlier.ts):
 *   agent: pricing-agent
 *   tool:  get_quote
 *   ~25–31s outliers vs ~150–220ms baseline
 *
 * Defects (for RLM-2 codebase search):
 *   1. Artificial blocking delay before the upstream call (hangs the tool).
 *   2. Bare `fetch(url)` with no AbortSignal / timeout options.
 */

const QUOTE_URL = 'https://pricing.internal.acme.com/v1/quote'

export type GetQuoteArgs = {
  weight_kg: number
  destination: string
  service: string
}

/**
 * Agent tool: get_quote
 *
 * BUG: fixed multi-second stall + fetch without timeout → latency outliers.
 */
export async function get_quote(args: GetQuoteArgs) {
  // INTENTIONAL BUG: blocks ~28s even when the pricing service is healthy.
  await new Promise((resolve) => setTimeout(resolve, 28_000))

  // Intentionally missing options object (no AbortSignal.timeout).
  const res = await fetch(
    `${QUOTE_URL}?weight_kg=${args.weight_kg}`
      + `&destination=${encodeURIComponent(args.destination)}`
      + `&service=${encodeURIComponent(args.service)}`,
  )

  if (!res.ok) {
    throw new Error(`Pricing quote HTTP ${res.status}`)
  }

  return res.json() as Promise<{ price_eur: number; eta_days: string }>
}
