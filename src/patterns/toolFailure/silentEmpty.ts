import type { PatternScenario } from '../../types'
import {
  createExecution,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/silent_empty.js
//
// SQL: agent_spans WHERE kind='tool' AND status='ok'
//   AND attributes->>'summary' IS NOT NULL
//   AND attributes->>'summary' ~* EMPTY_MESSAGE_REGEX
//
// CRITICAL: this detector does NOT inspect the structured tool output/result
// shape at all (there's no `tool.output`/`result_count` column check) — it
// reads a free-text `attributes.summary` string. An earlier version of this
// scenario only set a structured `{results: [], result_count: 0}` result and
// never would have matched. Fixed: every tool span now carries an
// `attributes.summary` string containing one of the regex's phrases
// ("no results", "empty response", "nothing returned", "none found", ...).
// Signature: silent_empty|<tool>  (no classifier).
export const silentEmpty: PatternScenario = {
  id: 'silent-empty',
  name: 'Silent empty',
  kind: 'agent-run',
  category: 'Tool Failure',
  description: "A tool returns success (200/ok) but its `attributes.summary` text says it found nothing.",
  scenario:
    'A knowledge agent calls `search_kb`, which succeeds (HTTP 200/ok) but sets `attributes.summary = "No results found for this query"`. The agent then answers as if nothing was found — a silent failure worth surfacing.',
  expectedBehavior:
    "Trodo's silent_empty SQL detector reads `attributes.summary` (a free-text field, not the structured output) and matches it against a regex for phrases like \"no results\"/\"empty response\"/\"nothing returned\" — this run's summary matches directly.",
  expectedSignal: 'Tool Failure › Silent empty signal for tool `search_kb`.',
  expectedSignalOccurrence:
    'One occurrence: search_kb returned ok, but attributes.summary = "No results found for this query".',
  verifyIn:
    'Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep. Issues → Tool Failure → silent_empty needs 3+ qualifying runs across users before it opens as an Issue.',
  dashboardFields: [
    'category = tool_failure, pattern = silent_empty',
    'signature = silent_empty|search_kb',
    'tool_name = search_kb, span status = ok',
    'attributes.summary = "No results found for this query" (matches EMPTY_MESSAGE_REGEX)',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'knowledge-agent')
    const input = { query: 'What is our refund policy for enterprise annual plans?' }
    const output =
      "I couldn't find anything in the knowledge base about that. You may want to contact your account manager."
    const args = { query: 'enterprise annual refund policy', top_k: 5 }
    const result = { results: [], result_count: 0 }
    const summary = 'No results found for this query'

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'knowledge-agent', durationMs: 1100, input, output }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 400,
          prompt: [{ role: 'user', content: input.query }],
          completion: { tool_calls: [{ name: 'search_kb', arguments: args }] },
          inputTokens: 175,
          outputTokens: 20,
          finishReason: 'tool_calls',
        }),
        createToolSpan({
          toolName: 'search_kb',
          arguments: args,
          result,
          httpMethod: 'POST',
          url: 'https://kb.internal.acme.com/v1/search',
          httpStatus: 200,
          startOffsetMs: 440,
          durationMs: 130,
          status: 'ok',
          attributes: { summary },
        }),
        createLlmSpan({
          name: 'chat gpt-4o (final answer)',
          model: 'gpt-4o',
          startOffsetMs: 600,
          durationMs: 460,
          prompt: [{ role: 'tool', content: JSON.stringify(result) }],
          completion: output,
          inputTokens: 90,
          outputTokens: 32,
          finishReason: 'stop',
        }),
      ],
    })
  },
}
