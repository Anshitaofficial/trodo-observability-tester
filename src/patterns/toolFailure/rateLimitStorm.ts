import type { PatternScenario, SpanModel } from '../../types'
import {
  createExecution,
  createFailure,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/rate_limit_storm.js
// SQL qualifies on status_code='429' OR RATE_LIMIT_MESSAGE_REGEX. IMPORTANT:
// unlike the tool_misuse detectors, this is SPAN-LEVEL, not run-level — every
// qualifying span becomes its OWN occurrence immediately (no in-detector
// burst grouping). This run's 5 spans therefore produce 5 separate
// signal_occurrences right away. The tradeoff: MIN_OCCURRENCES for this
// pattern is 10 (vs 3 for most others) — so ~2 triggers of this scenario
// (10 occurrences total) should be enough to cross the Issue threshold,
// rather than the 10+ triggers other patterns need.
// Signature: rate_limit_storm|<tool>  (no classifier).
export const rateLimitStorm: PatternScenario = {
  id: 'rate-limit-storm',
  name: 'Rate limit storm',
  kind: 'agent-run',
  category: 'Tool Failure',
  description: 'Bursts of HTTP 429 / quota / throttling responses from a tool in a short window.',
  scenario:
    'A research agent fans out several `web_search` calls in quick succession. The search provider throttles the burst and returns HTTP 429 with a Retry-After on five consecutive calls.',
  expectedBehavior:
    "Trodo's rate_limit_storm SQL detector qualifies each 429 tool span independently — this one run's 5 calls become 5 separate signal_occurrences, not one.",
  expectedSignal: 'Tool Failure › Rate limit storm signal for tool `web_search`.',
  expectedSignalOccurrence:
    'FIVE occurrences from this one trigger: each of the 5× HTTP 429 web_search spans qualifies on its own.',
  verifyIn:
    "Run → Signals tab shows all 5 raw occurrences right after the next 5-minute detection sweep. Issues → Tool Failure → rate_limit_storm needs 10 occurrences to fire (higher than most patterns) — 2 triggers of this scenario should be enough.",
  dashboardFields: [
    'category = tool_failure, pattern = rate_limit_storm',
    'signature = rate_limit_storm|web_search (×5 occurrences from this run)',
    'tool_name = web_search, status_code = "429"',
    'error_type = RateLimitError',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'research-agent')
    const input = { query: 'Summarise recent coverage of the Q3 earnings call.' }
    const output =
      'I hit rate limits while searching and could not gather enough sources. Please retry in a minute.'

    const burst: SpanModel[] = Array.from({ length: 5 }, (_, i) =>
      createToolSpan({
        toolName: 'web_search',
        arguments: { query: `Q3 earnings call coverage page ${i + 1}` },
        httpMethod: 'GET',
        url: 'https://search.provider.com/v1/search',
        httpStatus: 429,
        startOffsetMs: 600 + i * 180,
        durationMs: 90,
        failure: createFailure({
          errorType: '429',
          exceptionType: 'RateLimitError',
          message: `429 Too Many Requests (Retry-After: 30s) on web_search attempt ${i + 1}`,
          httpStatus: 429,
          stacktrace:
            'RateLimitError: 429 Too Many Requests\n'
            + '    at web_search (fixtures/buggy-agents/research-agent/tools/web_search.ts:40)\n',
        }),
      }),
    )

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'research-agent', durationMs: 2000, input, output }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 520,
          prompt: [{ role: 'user', content: input.query }],
          completion: { tool_calls: Array(5).fill({ name: 'web_search' }) },
          inputTokens: 190,
          outputTokens: 40,
          finishReason: 'tool_calls',
        }),
        ...burst,
      ],
    })
  },
}
