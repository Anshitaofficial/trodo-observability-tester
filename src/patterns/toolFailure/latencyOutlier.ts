import type { PatternScenario } from '../../types'
import {
  createExecution,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/latency_outlier.js
//
// Exact real thresholds (not approximations): baseline = per-tool rolling
// p95 computed via percentile_cont(0.95) over a 30-day window
// (BASELINE_DAYS), gated on a MINIMUM of 50 successful calls in that window
// (MIN_BASELINE_N) — tools with fewer than 50 successful calls get NO
// baseline row at all and are silently skipped (an inner JOIN excludes
// them). A span only qualifies as an outlier when
// duration_ms > p95_ms * 5 (SLOWDOWN_FACTOR). Signature: latency_outlier|<tool>
// (no classifier — the severity/slowdown_bucket in the public docs is
// signal_payload evidence only, not part of the signature).
//
// This scenario needs volume in BOTH directions: most triggers return a
// realistic ~150-220ms duration (building toward the 50-sample baseline
// floor), and roughly 1 in 4 triggers injects a genuine ~25-31s outlier —
// comfortably >5x even a slow ~220ms p95. Fire this 50+ times before a
// baseline can exist at all, then continue firing for outlier occurrences.
const BASELINE_MIN_MS = 150
const BASELINE_MAX_MS = 220
const OUTLIER_MIN_MS = 25000
const OUTLIER_MAX_MS = 31000
const OUTLIER_PROBABILITY = 0.25

function randomBetween(min: number, max: number): number {
  return Math.round(min + Math.random() * (max - min))
}

export const latencyOutlier: PatternScenario = {
  id: 'latency-outlier',
  name: 'Latency outlier',
  kind: 'agent-run',
  category: 'Tool Failure',
  description: 'A tool returns 200/ok but takes far longer than its usual p95 latency.',
  scenario:
    'A pricing agent calls `get_quote`. Most calls land near the ~150-220ms baseline; roughly 1 in 4 triggers a severe outlier (~25-31s) — still HTTP 200/ok, just far above its usual p95.',
  expectedBehavior:
    "Trodo's latency_outlier detector needs >=50 successful get_quote calls in a 30-day window before it computes a p95 baseline at all; once that exists, any call taking >5x the p95 qualifies as an outlier.",
  expectedSignal: 'Tool Failure › Latency outlier signal for tool `get_quote`.',
  expectedSignalOccurrence:
    'One occurrence per outlier call: get_quote succeeded but took ~25,000-31,000 ms (>5x the ~150-220ms baseline p95).',
  verifyIn:
    'Issues → Tool Failure → latency_outlier. Fire this pattern 50+ times first so a p95 baseline exists at all (below 50 samples, get_quote has NO baseline and outliers are silently skipped), then confirm slow calls are flagged and fast calls are NOT.',
  dashboardFields: [
    'category = tool_failure, pattern = latency_outlier',
    'signature = latency_outlier|get_quote',
    'span status = ok, status_code = "200"',
    'duration_ms: ~150-220 (baseline) vs ~25,000-31,000 (outlier, >5x p95)',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'pricing-agent')
    const input = { query: 'What is the shipping quote for a 12kg parcel to Berlin?' }
    const output = 'The shipping quote for a 12 kg parcel to Berlin is €42.10 (standard, 3–5 days).'
    const args = { weight_kg: 12, destination: 'Berlin, DE', service: 'standard' }
    const result = { price_eur: 42.1, eta_days: '3-5' }

    const mode = ctx.syntheticMode ?? 'random'
    const isOutlier = mode === 'outlier'
      ? true
      : mode === 'baseline'
        ? false
        : Math.random() < OUTLIER_PROBABILITY
    const toolDurationMs = isOutlier
      ? randomBetween(OUTLIER_MIN_MS, OUTLIER_MAX_MS)
      : randomBetween(BASELINE_MIN_MS, BASELINE_MAX_MS)

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({
          name: 'pricing-agent',
          durationMs: 460 + toolDurationMs + 100,
          input,
          output,
        }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 420,
          prompt: [{ role: 'user', content: input.query }],
          completion: { tool_calls: [{ name: 'get_quote', arguments: args }] },
          inputTokens: 165,
          outputTokens: 24,
          finishReason: 'tool_calls',
        }),
        createToolSpan({
          toolName: 'get_quote',
          arguments: args,
          result,
          httpMethod: 'POST',
          url: 'https://pricing.internal.acme.com/v1/quote',
          httpStatus: 200,
          startOffsetMs: 460,
          durationMs: toolDurationMs,
          status: 'ok',
          attributes: {
            'trodo.tool.p95_baseline_ms': 180,
            'trodo.tool.is_synthetic_outlier': isOutlier,
          },
        }),
      ],
    })
  },
}
