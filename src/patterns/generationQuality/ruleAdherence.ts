import type { PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: generation_quality/rule_adherence.js
// A_mech = passed_checks / total_checks. FAIL when < 1.0.
// Signature: rule_adherence|<node>|<failed_check>
export const ruleAdherence: PatternScenario = {
  id: 'rule-adherence',
  name: 'Rule adherence',
  kind: 'agent-run',
  category: 'Generation Quality',
  description: 'The LLM violated mechanical instruction rules (JSON, word cap, required phrases).',
  scenario:
    'An inventory agent must reply with strict JSON, but the model output is truncated and fails JSON.parse.',
  expectedBehavior:
    "Trodo extracts checkable rules from system_instruction (JSON requested) and fails when output is not valid JSON.",
  expectedSignal: 'Generation Quality › Rule adherence on `check_stock.llm`.',
  expectedSignalOccurrence: 'One occurrence: json_requested check failed.',
  verifyIn:
    'Run → Signals tab + AI Score bars after detection sweep.',
  dashboardFields: [
    'category = generation_quality, pattern = rule_adherence',
    'signature = rule_adherence|check_stock.llm|json_requested',
    'system_instruction requests JSON',
    'output fails JSON.parse',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'inventory-agent')
    const input = {
      query: 'Is SKU-4491 in stock? Respond as JSON.',
      system_instruction: 'Respond in JSON with fields sku, in_stock, qty.',
    }
    const output = '{"sku": "SKU-4491", "in_stock": true, "qty": '

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'inventory-agent', durationMs: 700, input, output }),
        createLlmSpan({
          name: 'check_stock.llm',
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 620,
          prompt: input,
          completion: output,
          inputTokens: 150,
          outputTokens: 24,
          finishReason: 'length',
        }),
      ],
    })
  },
}
