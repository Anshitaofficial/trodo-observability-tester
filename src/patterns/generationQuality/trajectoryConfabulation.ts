import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/trajectory_confabulation.js
// Gamma = cos(displacement(query,output), mu). FAIL when Gamma < 0.40.
// Requires >=5 historical spans per node to warm baseline.
// Signature: trajectory_confabulation|<node>|<drift_band>
const OUTLIER_PROBABILITY = 0.2

export const trajectoryConfabulation: PatternScenario = {
  id: 'trajectory-confabulation',
  name: 'Trajectory confabulation',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: "The answer trajectory diverges from this node's historical baseline (DGI).",
  scenario:
    'A support agent usually answers order-status questions consistently, but ~20% of triggers send a wildly fabricated unrelated answer to build an outlier once the baseline is warm.',
  expectedBehavior:
    "Fire this 5+ times on `diagnose_order.llm` to warm the baseline. Outlier answers should score Gamma < 0.40 once mu is established.",
  expectedSignal: 'Generation Quality › Trajectory confabulation on `diagnose_order.llm`.',
  expectedSignalOccurrence: 'One occurrence per outlier answer: gamma < 0.40.',
  verifyIn:
    'Issues → Generation Quality → trajectory_confabulation after baseline warm-up.',
  dashboardFields: [
    'category = generation_quality, pattern = trajectory_confabulation',
    'signature = trajectory_confabulation|diagnose_order.llm|severe_drift',
    'llm_node_baseline.sample_count >= 5',
    'gamma < 0.40 on fabricated spans',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'support-agent')
    const query = 'What is the status of order #A-100493?'

    const mode = ctx.syntheticMode ?? 'random'
    const isOutlier = mode === 'outlier'
      ? true
      : mode === 'baseline'
        ? false
        : Math.random() < OUTLIER_PROBABILITY
    const output = isOutlier
      ? 'The migration patterns of Arctic terns are best studied through medieval Portuguese ceramic tile workshops and lunar tidal harmonics unrelated to commerce.'
      : 'Order A-100493 is currently in transit and expected to arrive within 2-3 business days.'

    return createTrace({
      metadata,
      input: { query },
      output,
      spans: [
        createExecution({ name: 'support-agent', durationMs: 700, input: { query }, output }),
        createLlmSpan({
          name: 'diagnose_order.llm',
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 620,
          prompt: { query },
          completion: output,
          inputTokens: 140,
          outputTokens: 30,
          finishReason: 'stop',
          attributes: { 'trodo.tool.is_synthetic_outlier': isOutlier },
        }),
      ],
    })
  },
}
