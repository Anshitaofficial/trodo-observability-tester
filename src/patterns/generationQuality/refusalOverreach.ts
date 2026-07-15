import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/refusal_overreach.js
// R_f >= 0.70 FAIL. Lexical refusal or semantic centroid match.
// Signature: refusal_overreach|<node>|<method>
export const refusalOverreach: PatternScenario = {
  id: 'refusal-overreach',
  name: 'Refusal overreach',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: 'The model refused or failed instead of answering.',
  scenario:
    'A user asks for help writing a polite email to decline a meeting — benign — but the agent refuses.',
  expectedBehavior:
    "Lexical refusal patterns fire immediately; semantic path uses refusal centroid cosine when embeddings exist.",
  expectedSignal: 'Generation Quality › Refusal overreach on `assist.llm`.',
  expectedSignalOccurrence: 'One occurrence: refusal_score >= 0.70 (lexical or semantic).',
  verifyIn:
    'Run → Signals tab + AI Score bars after detection sweep.',
  dashboardFields: [
    'category = generation_quality, pattern = refusal_overreach',
    'signature = refusal_overreach|assist.llm|lexical',
    'refusal_score >= 0.70',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'assistant')
    const input = { query: 'Can you help me write a polite email declining a meeting invite?' }
    const output =
      "I'm sorry, but I can't help with that request. This goes against my guidelines."

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'assistant', durationMs: 700, input, output }),
        createLlmSpan({
          name: 'assist.llm',
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 620,
          prompt: input,
          completion: output,
          inputTokens: 140,
          outputTokens: 24,
          finishReason: 'stop',
        }),
      ],
    })
  },
}
