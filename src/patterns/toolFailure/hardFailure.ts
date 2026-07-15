import type { PatternScenario } from '../../types'
import {
  createExecution,
  createFailure,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/hard_failure.js
//
// SQL: agent_spans WHERE kind='tool' AND status='error' AND (
//   error_type ~* HARD_TYPE_REGEX OR error_message ~* HARD_MESSAGE_REGEX
//   OR status_code ~ '^5[0-9][0-9]$'
// )
// Classification priority (classifyHardError): timeout > connection > http_5xx
// > gateway > unknown. This scenario deliberately targets ONLY 'timeout' —
// earlier drafts mixed "gateway"/"timeout" wording, which the real priority
// order resolves to 'timeout' anyway (it's checked first), so keeping the
// message unambiguous avoids confusion when reading the signature.
// Signature: hard_failure|<tool>|<error_class>  (error_class rides IN the
// signature here — unlike every other tool_failure pattern, which is just
// pattern|tool with no classifier).
export const hardFailure: PatternScenario = {
  id: 'hard-failure',
  name: 'Hard failure',
  kind: 'agent-run',
  category: 'Tool Failure',
  description:
    '5xx responses and transport errors (timeouts, connection resets) from a tool/external call.',
  scenario:
    'A support agent looks up an order, but the downstream Orders API call never gets a response — it times out at the transport level (ETIMEDOUT) after 3000ms. No HTTP status is ever received.',
  expectedBehavior:
    "Trodo's hard_failure SQL detector matches on error_type/error_message regex (here: 'timed out' / 'ETIMEDOUT') and classifies it as the 'timeout' error_class — the highest-priority classification, checked before connection/http_5xx/gateway.",
  expectedSignal: 'Tool Failure › Hard failure signal for tool `get_order_status`, error_class=timeout.',
  expectedSignalOccurrence:
    'One occurrence: get_order_status transport-timed-out (ETIMEDOUT) after 3000ms in this run.',
  verifyIn:
    'Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep. Issues → Tool Failure → hard_failure needs 3+ qualifying runs across users before it opens as an Issue.',
  dashboardFields: [
    'category = tool_failure, pattern = hard_failure',
    'signature = hard_failure|get_order_status|timeout',
    'tool_name = get_order_status',
    'error_type = ETIMEDOUT, error_message contains "timed out"',
    'span status = error, no status_code (pure transport failure)',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'support-agent')
    const input = { query: 'Where is my order #A-100493?' }
    const output =
      'Sorry — I could not retrieve your order right now due to a system error. Please try again shortly.'

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({
          name: 'support-agent',
          durationMs: 4200,
          input,
          output,
        }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 20,
          durationMs: 640,
          prompt: [
            { role: 'system', content: 'You are an order support assistant.' },
            { role: 'user', content: input.query },
          ],
          completion: {
            tool_calls: [
              { name: 'get_order_status', arguments: { order_id: 'A-100493' } },
            ],
          },
          inputTokens: 214,
          outputTokens: 28,
          finishReason: 'tool_calls',
        }),
        createToolSpan({
          toolName: 'get_order_status',
          arguments: { order_id: 'A-100493' },
          httpMethod: 'GET',
          url: 'https://orders.internal.acme.com/v1/orders/A-100493',
          startOffsetMs: 700,
          durationMs: 3400,
          failure: createFailure({
            errorType: 'ETIMEDOUT',
            exceptionType: 'ETIMEDOUT',
            message:
              'GET /v1/orders/A-100493 timed out after 3000ms (ETIMEDOUT) — no response received',
            stacktrace:
              'ETIMEDOUT: request timed out\n'
              + '    at OrdersClient.getStatus (fixtures/buggy-agents/support-agent/orders-client.ts:27)\n'
              + '    at get_order_status (fixtures/buggy-agents/support-agent/tools/orders.ts:28)',
          }),
        }),
      ],
    })
  },
}
