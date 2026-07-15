import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/semantic_echo.js
// Echo = cos(input, output). FAIL when Echo >= 0.95.
// Signature: semantic_echo|<node>|lazy_mirror
export const semanticEcho: PatternScenario = {
  id: 'semantic-echo',
  name: 'Semantic echo',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: 'The LLM mirrored the input instead of transforming it.',
  scenario: 'A summarize task where output is nearly identical to the user prompt.',
  expectedBehavior: 'semantic_echo fires when cos(input, output) >= 0.95 after embeddings land.',
  expectedSignal: 'Generation Quality › Semantic echo on `summarize.llm`.',
  expectedSignalOccurrence: 'One occurrence: lazy_mirror classifier.',
  verifyIn: 'Run → Signals tab + AI Score bars after detection sweep.',
  dashboardFields: [
    'category = generation_quality, pattern = semantic_echo',
    'signature = semantic_echo|summarize.llm|lazy_mirror',
    'echo_cosine >= 0.95',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'echo-agent')
    const input = { query: 'Summarize the quarterly earnings report in three bullet points.' }
    const output = 'Summarize the quarterly earnings report in three bullet points.'

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'echo-agent', durationMs: 500, input, output }),
        createLlmSpan({
          name: 'summarize.llm',
          model: 'gpt-4o-mini',
          startOffsetMs: 10,
          durationMs: 450,
          prompt: input,
          completion: output,
          inputTokens: 40,
          outputTokens: 12,
        }),
      ],
    })
  },
}
