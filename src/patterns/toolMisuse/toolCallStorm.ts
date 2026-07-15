import type { PatternScenario, SpanModel } from '../../types'
import {
  createExecution,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_misuse/tool_call_storm.js
//
// Tier-1 SQL detector — no span inspection at all. It queries
// `agent_runs.tool_count > STORM_THRESHOLD` (10) directly; every fetched run
// IS a storm and immediately becomes an occurrence. `tool_count` is the
// aggregate this tester computes from `spans.filter(kind === 'tool').length`
// (see otel/runIngest.ts), so the only requirement is >=11 tool-kind spans in
// one run — unlike agent_loop, the calls do NOT need to be identical
// ("distinct from agent_loop... tool_call_storm is about VOLUME regardless
// of redundancy"). Distinct URLs/args are used here on purpose so this
// scenario tests tool_call_storm in isolation, without also tripping
// agent_loop's repeat-bucket check.
const CALL_COUNT = 15 // > STORM_THRESHOLD (10); lands in the 11-25 bucket

export const toolCallStorm: PatternScenario = {
  id: 'tool-call-storm',
  name: 'Tool call storm',
  kind: 'agent-run',
  category: 'Tool Misuse',
  description:
    'The agent fires more than 10 tool calls in a single run — unbounded fan-out or a planning failure, regardless of whether any two calls are identical.',
  scenario:
    'A research agent needs to check 15 product pages one at a time instead of batching them, calling `fetch_url` 15 times — each with a different URL — inside a single run.',
  expectedBehavior:
    "Trodo's tool_call_storm detector (Tool Misuse, Tier-1 SQL) reads `agent_runs.tool_count` directly; this run's tool_count is 15 (>10), so it unconditionally qualifies and writes one occurrence — no per-span inspection needed.",
  expectedSignal: 'Tool Misuse › Tool call storm signal on the `research-agent` run.',
  expectedSignalOccurrence:
    'One occurrence: 15 tool calls in a single run (storm_bucket = "11-25"), exceeding the >10 threshold.',
  verifyIn:
    "Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep (no threshold to gate a single run's occurrence). Issues → Tool Misuse → tool_call_storm needs 3+ qualifying runs across users before it opens as an Issue.",
  dashboardFields: [
    'category = tool_misuse, pattern = tool_call_storm',
    'agent_runs.tool_count = 15 (> STORM_THRESHOLD 10)',
    'storm_bucket = "11-25"',
    'tool_name = fetch_url (x15, distinct urls — not a repeat-loop)',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'research-agent')
    const urls = Array.from(
      { length: CALL_COUNT },
      (_, i) => `https://shop.example.com/products/${1000 + i}`,
    )
    const input = { query: 'Compare prices and availability across these 15 product pages.' }
    const output =
      'I checked all 15 product pages — here is a price and availability comparison across them.'

    const toolSpans: SpanModel[] = urls.map((url, i) =>
      createToolSpan({
        toolName: 'fetch_url',
        arguments: { url },
        result: { status: 200, title: `Product ${1000 + i}` },
        httpMethod: 'GET',
        url,
        httpStatus: 200,
        startOffsetMs: 500 + i * 140,
        durationMs: 110,
        status: 'ok',
        attributes: { 'trodo.tool.storm_index': i + 1 },
      }),
    )

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({
          name: 'research-agent',
          durationMs: 500 + CALL_COUNT * 140 + 200,
          input,
          output,
        }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 420,
          prompt: [{ role: 'user', content: input.query }],
          completion: {
            tool_calls: urls.map((url) => ({ name: 'fetch_url', arguments: { url } })),
          },
          inputTokens: 240,
          outputTokens: 60,
          finishReason: 'tool_calls',
        }),
        ...toolSpans,
      ],
    })
  },
}
