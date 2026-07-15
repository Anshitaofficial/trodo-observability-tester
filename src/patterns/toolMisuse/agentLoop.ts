import type { PatternScenario, SpanModel } from '../../types'
import {
  createExecution,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_misuse/agent_loop.js
//
// Tier-1 heuristic (SQL/JS, no LLM). Reads all `kind='tool'` spans for a run,
// groups them by (tool_name, sha256(JSON.stringify(attributes.input))), and
// qualifies the run if any bucket has >= LOOP_MIN_REPEATS (3) identical calls.
// Emits ONE occurrence per looping run, immediately visible on that run's
// Signals tab (no cross-run threshold to write the occurrence — only
// aggregating repeats into an "Issue" needs more qualifying runs/users).
// Detection itself runs on Trodo's 5-minute cron sweep, not on ingest.
//
// Critical wire detail: the detector reads args from
// `attributes['tool.input'] ?? attributes.input` — NOT the span's top-level
// `input` field — so the SAME arguments object must be mirrored into
// `attributes.input` on every repeated call (createToolSpan does this
// automatically; see src/payloads/builders/span.ts).
export const agentLoop: PatternScenario = {
  id: 'agent-loop',
  name: 'Agent loop',
  kind: 'agent-run',
  category: 'Tool Misuse',
  description:
    'The agent calls the SAME tool with the SAME arguments >=3 times in one run — a tight loop that burns budget without new information.',
  scenario:
    'A support agent calls `get_order_status` for order A-100493 three times in a row within one run, getting the same ambiguous "processing" result each time and retrying without changing anything.',
  expectedBehavior:
    "Trodo's agent_loop heuristic detector (Tool Misuse, Tier-1, no LLM) groups this run's tool spans by (tool_name, args-hash); the get_order_status bucket has 3 identical calls, which qualifies the run and writes one occurrence immediately. Allow up to ~5 minutes for Trodo's detection cron to scan it.",
  expectedSignal: 'Tool Misuse › Agent loop signal for tool `get_order_status`.',
  expectedSignalOccurrence:
    'One occurrence: get_order_status called 3x with byte-identical arguments in a single run (redundant_spans = 3).',
  verifyIn:
    "Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep (no threshold to gate a single run's occurrence). Issues → Tool Misuse → agent_loop needs 3+ qualifying runs across users before it opens as an Issue.",
  dashboardFields: [
    'category = tool_misuse, pattern = agent_loop',
    'tool_name = get_order_status (x3)',
    'attributes.input identical (JSON.stringify match) across all 3 calls',
    'looped_tools payload: [{ tool: "get_order_status", repeats: 3 }]',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'support-agent')
    const input = { query: 'Where is my order A-100493? Please check again.' }
    const output =
      "I'm still showing that order A-100493 is processing. I don't have any new information to share yet."
    // MUST be the exact same object (same key order) across all 3 calls so
    // JSON.stringify(args) hashes identically — that's what the detector's
    // sha256Of(args) bucket key depends on.
    const args = { order_id: 'A-100493' }
    const result = { status: 'processing', updated_at: null }

    const repeats: SpanModel[] = [0, 1, 2].map((i) =>
      createToolSpan({
        toolName: 'get_order_status',
        arguments: args,
        result,
        httpMethod: 'GET',
        url: 'https://orders.internal.acme.com/v1/orders/A-100493',
        httpStatus: 200,
        startOffsetMs: 500 + i * 700,
        durationMs: 180,
        status: 'ok',
        attributes: { 'trodo.tool.loop_iteration': i + 1 },
      }),
    )

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'support-agent', durationMs: 2600, input, output }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 420,
          prompt: [{ role: 'user', content: input.query }],
          completion: {
            tool_calls: [
              { name: 'get_order_status', arguments: args },
              { name: 'get_order_status', arguments: args },
              { name: 'get_order_status', arguments: args },
            ],
          },
          inputTokens: 180,
          outputTokens: 30,
          finishReason: 'tool_calls',
        }),
        ...repeats,
      ],
    })
  },
}
