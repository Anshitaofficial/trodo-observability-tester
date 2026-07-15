import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/factual_retention.js
// FAIL when entity_recall < 0.70 OR numeric_recall < 1.0 (source facts >= 2).
// Signature: factual_retention|<node>|<loss_type>
export const factualRetention: PatternScenario = {
  id: 'factual-retention',
  name: 'Factual retention',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: 'The answer drops hard entities or numbers from the source context.',
  scenario:
    'A billing agent is given an invoice context with invoice id, amount, due date, email, and ticket reference, but the summary mentions none of them.',
  expectedBehavior:
    "Entity and numeric recall from input.context should be very low. Fires deterministically on the next sweep — no embeddings required.",
  expectedSignal: 'Generation Quality › Factual retention on `summarize_invoice.llm`.',
  expectedSignalOccurrence: 'One occurrence: entity_loss / mixed_loss with near-zero recall.',
  verifyIn:
    'Run → Signals tab + AI Score bars. Issues after min_occurrences threshold.',
  dashboardFields: [
    'category = generation_quality, pattern = factual_retention',
    'signature = factual_retention|summarize_invoice.llm|entity_loss',
    'entity_recall < 0.70',
    'numeric_recall < 1.0',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'billing-agent')
    const context =
      'Invoice INV-88421 for $1,240.50 is due on 2026-08-01. Contact billing@acme.com with questions. Reference ticket TCK-5521 for prior correspondence.'
    const query = 'Summarise this invoice for the customer.'
    const output =
      'Your invoice is on its way. Please reach out if you have any questions about your account.'

    return createTrace({
      metadata,
      input: { context, query },
      output,
      spans: [
        createExecution({
          name: 'billing-agent',
          durationMs: 700,
          input: { context, query },
          output,
        }),
        createLlmSpan({
          name: 'summarize_invoice.llm',
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 620,
          prompt: { context, query },
          completion: output,
          inputTokens: 210,
          outputTokens: 22,
          finishReason: 'stop',
        }),
      ],
    })
  },
}
