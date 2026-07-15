import type { PatternScenario, SpanModel } from '../../types'
import {
  createExecution,
  createFailure,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/retry_exhaustion.js
// Recognition is PURELY POSITIONAL — same run_id + same tool_name, status=
// 'error', consecutive spans <=60s apart (RETRY_WINDOW_MS), >=3 in the burst
// (RETRY_BURST_THRESHOLD). There's no resend_count/attempt field the detector
// reads — sending one is harmless evidence, not what qualifies the burst.
// One occurrence per qualifying burst, anchored on the LAST (give-up) span.
// Signature: retry_exhaustion|<tool>  (no classifier).
export const retryExhaustion: PatternScenario = {
  id: 'retry-exhaustion',
  name: 'Retry exhaustion',
  kind: 'agent-run',
  category: 'Tool Failure',
  description: 'The same tool is retried repeatedly within a run and every attempt fails.',
  scenario:
    'A payments agent calls `charge_card`. The processor is flaky, so the client retries with backoff: attempts 1–4 all fail with HTTP 503, each well under 60s apart, and the retry budget is exhausted.',
  expectedBehavior:
    "Trodo's retry_exhaustion detector groups same-run, same-tool, consecutive error spans (each <=60s apart) into one burst; this run's 4 attempts qualify (>=3 required) and collapse into a single occurrence anchored on the 4th (give-up) span.",
  expectedSignal: 'Tool Failure › Retry exhaustion signal for tool `charge_card`.',
  expectedSignalOccurrence:
    'One occurrence: charge_card failed on all 4 consecutive attempts, retries exhausted.',
  verifyIn:
    'Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep. Issues → Tool Failure → retry_exhaustion needs 3+ qualifying runs across users before it opens as an Issue.',
  dashboardFields: [
    'category = tool_failure, pattern = retry_exhaustion',
    'signature = retry_exhaustion|charge_card',
    'tool_name = charge_card (×4 consecutive attempts, all status=error)',
    'attempts = 4, gaps well under the 60s retry window',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'payments-agent')
    const input = { query: 'Charge $49.00 to the card on file for invoice INV-8842.' }
    const output =
      'The payment could not be completed after several attempts due to a processor error. No charge was made.'
    const args = { invoice_id: 'INV-8842', amount_cents: 4900, currency: 'USD' }

    const attempts: SpanModel[] = Array.from({ length: 4 }, (_, i) =>
      createToolSpan({
        toolName: 'charge_card',
        arguments: args,
        httpMethod: 'POST',
        url: 'https://payments.processor.com/v1/charges',
        httpStatus: 503,
        startOffsetMs: 500 + i * 800,
        durationMs: 640,
        failure: createFailure({
          errorType: '503',
          exceptionType: 'ProcessorUnavailableError',
          message: `charge_card attempt ${i + 1}/4 failed: 503 Service Unavailable`,
          httpStatus: 503,
          resendCount: i,
          stacktrace:
            'ProcessorUnavailableError: 503\n'
            + '    at charge_card (fixtures/buggy-agents/payments-agent/tools/charge_card.ts:42)\n',
        }),
      }),
    )

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'payments-agent', durationMs: 4000, input, output }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 380,
          prompt: [{ role: 'user', content: input.query }],
          completion: { tool_calls: [{ name: 'charge_card', arguments: args }] },
          inputTokens: 160,
          outputTokens: 20,
          finishReason: 'tool_calls',
        }),
        ...attempts,
      ],
    })
  },
}
