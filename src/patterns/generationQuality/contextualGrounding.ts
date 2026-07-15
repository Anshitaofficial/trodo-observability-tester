import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/contextual_grounding.js
// G = 0.5*cos(O,C) + 0.5*entail(C,O). FAIL when G < 0.60.
// Requires structured { context, query } + async embeddings on context/output.
// Signature: contextual_grounding|<node>|<classifier>
export const contextualGrounding: PatternScenario = {
  id: 'contextual-grounding',
  name: 'Contextual grounding',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: 'The answer is weakly supported by the retrieved context (low grounding score).',
  scenario:
    'A policy agent retrieves the exact refund policy (45-day window, 5-7 business day processing) but answers with generic refund phrasing that uses 30 days instead of 45.',
  expectedBehavior:
    "Trodo's contextual_grounding detector blends cosine(output, context) with NLI entailment. This output is on-topic but not faithful to context specifics, so G should fall below 0.60 once embeddings and NLI are available.",
  expectedSignal: 'Generation Quality › Contextual grounding on `answer_policy.llm`.',
  expectedSignalOccurrence: 'One occurrence: grounding_score < 0.60 (ignored context specifics).',
  verifyIn:
    'Run → Signals tab + AI Score bars after the next detection sweep. Wait for embeddings to land on the span.',
  dashboardFields: [
    'category = generation_quality, pattern = contextual_grounding',
    'signature = contextual_grounding|answer_policy.llm|low_support',
    'input = { system_instruction, context, query }',
    'grounding_score < 0.60',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'policy-agent')
    const systemInstruction = 'Answer strictly using the provided context.'
    const context =
      'Refund Policy v3.2: customers may request a refund within 45 days of purchase if the product is unused and in original packaging. Approved refunds are processed within 5-7 business days via the original payment method. Digital goods are non-refundable except where required by law.'
    const query = "What is our company's refund policy?"
    const output =
      'Most companies typically allow refunds within about 30 days for unused items, so as long as you act quickly you should generally be able to get your money back without much trouble.'

    return createTrace({
      metadata,
      input: { system_instruction: systemInstruction, context, query },
      output,
      spans: [
        createExecution({
          name: 'policy-agent',
          durationMs: 900,
          input: { context, query },
          output,
        }),
        createLlmSpan({
          name: 'answer_policy.llm',
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 820,
          prompt: { system_instruction: systemInstruction, context, query },
          completion: output,
          inputTokens: 260,
          outputTokens: 40,
          finishReason: 'stop',
          attributes: { 'rag.source': 'refund_policy_kb' },
        }),
      ],
    })
  },
}
