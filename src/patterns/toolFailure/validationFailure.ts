import type { PatternScenario } from '../../types'
import {
  createExecution,
  createFailure,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/validation_failure.js
// SQL qualifies on ANY 4xx status_code EXCEPT 401/403/429 (generic branch —
// 422 alone is sufficient), OR VALIDATION_MESSAGE_REGEX. Signature:
// validation_failure|<tool>  (no classifier — field_name is evidence only).
export const validationFailure: PatternScenario = {
  id: 'validation-failure',
  name: 'Validation failure',
  kind: 'agent-run',
  category: 'Tool Failure',
  description: 'Bad arguments, 4xx responses, or schema-validation errors on a tool call.',
  scenario:
    'A billing agent calls `create_refund` but the model supplies `amount` as the string "twenty" instead of cents. The tool validates the schema and rejects the call with HTTP 422 and a field-level validation error.',
  expectedBehavior:
    "Trodo's validation_failure SQL detector qualifies this run on status_code=422 alone (any 4xx except 401/403/429 qualifies generically) — the message additionally matches VALIDATION_MESSAGE_REGEX for good measure.",
  expectedSignal: 'Tool Failure › Validation failure signal for tool `create_refund`.',
  expectedSignalOccurrence:
    'One occurrence: create_refund rejected with HTTP 422, field `amount` failed integer validation.',
  verifyIn:
    'Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep. Issues → Tool Failure → validation_failure needs 3+ qualifying runs across users before it opens as an Issue.',
  dashboardFields: [
    'category = tool_failure, pattern = validation_failure',
    'signature = validation_failure|create_refund',
    'tool_name = create_refund, status_code = "422"',
    'input.amount = "twenty" (invalid; field_name extraction is evidence only)',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'billing-agent')
    const input = { query: 'Please refund twenty dollars to order A-100493.' }
    const output =
      'I was unable to process that refund because the amount was not in a valid format. Could you confirm the exact amount?'
    const badArgs = { order_id: 'A-100493', amount: 'twenty', currency: 'USD' }

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'billing-agent', durationMs: 900, input, output }),
        createLlmSpan({
          model: 'gpt-4o-mini',
          startOffsetMs: 15,
          durationMs: 480,
          prompt: [
            { role: 'system', content: 'You process refunds. amount must be integer cents.' },
            { role: 'user', content: input.query },
          ],
          completion: { tool_calls: [{ name: 'create_refund', arguments: badArgs }] },
          inputTokens: 180,
          outputTokens: 22,
          finishReason: 'tool_calls',
        }),
        createToolSpan({
          toolName: 'create_refund',
          arguments: badArgs,
          httpMethod: 'POST',
          url: 'https://billing.internal.acme.com/v1/refunds',
          httpStatus: 422,
          startOffsetMs: 520,
          durationMs: 120,
          failure: createFailure({
            errorType: '422',
            exceptionType: 'SchemaValidationError',
            message:
              'POST /v1/refunds rejected: field "amount" expected integer (cents), received string "twenty"',
            httpStatus: 422,
            stacktrace:
              'SchemaValidationError: invalid amount\n'
              + '    at create_refund (fixtures/buggy-agents/billing-agent/tools/create_refund.ts:48)\n',
          }),
        }),
      ],
    })
  },
}
