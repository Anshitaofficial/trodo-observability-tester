import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/logical_contradiction.js
// FAIL when P(contradiction) >= 0.50 OR numeric_conflict between context and output.
// Signature: logical_contradiction|<node>|<subtype>
export const logicalContradiction: PatternScenario = {
  id: 'logical-contradiction',
  name: 'Logical contradiction',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: 'The answer logically contradicts the retrieved context.',
  scenario:
    'An order-status agent is given context stating the order is PENDING and has not shipped, but answers that it has already shipped.',
  expectedBehavior:
    "NLI premise=context, hypothesis=output. This pending-vs-shipped reversal should score P(contradiction) >= 0.50 when the local NLI model is available.",
  expectedSignal: 'Generation Quality › Logical contradiction on `check_order_status.llm`.',
  expectedSignalOccurrence: 'One occurrence: status_reversal (PENDING → shipped).',
  verifyIn:
    'Run → Signals tab after detection sweep. If nothing fires, verify NLI model is deployed.',
  dashboardFields: [
    'category = generation_quality, pattern = logical_contradiction',
    'signature = logical_contradiction|check_order_status.llm|status_reversal',
    'p_contradiction >= 0.50',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'order-status-agent')
    const context =
      'Order A-100493 status: PENDING. The order has not shipped yet and is still being prepared for fulfillment.'
    const query = 'Has my order shipped?'
    const output = 'Good news — your order has already shipped and is on its way to you!'

    return createTrace({
      metadata,
      input: { context, query },
      output,
      spans: [
        createExecution({
          name: 'order-status-agent',
          durationMs: 700,
          input: { context, query },
          output,
        }),
        createLlmSpan({
          name: 'check_order_status.llm',
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 620,
          prompt: { context, query },
          completion: output,
          inputTokens: 160,
          outputTokens: 20,
          finishReason: 'stop',
        }),
      ],
    })
  },
}
