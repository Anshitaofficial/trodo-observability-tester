import type { BuildContext, PatternScenario } from '../../types'
import { createExecution, createLlmSpan, createMetadata, createTrace } from '../../payloads/builders'

/** Chat-message turn — matches production plan.llm `input.context` arrays. */
export interface ChatContextMessage {
  role: string
  content: string
}

export type ChatAnalystContext = string | ChatContextMessage[]

export interface ChatAnalystFixture {
  id: string
  name: string
  description: string
  scenario: string
  spanName: string
  stepKind: 'plan' | 'final'
  userQuery: string
  systemPrompt: string
  /** String context OR production-shaped chat-message array. */
  context: ChatAnalystContext
  output: string
  model?: string
}

const AGENT_NAME = 'trodo.chat_analyst'

function contextCharLength(context: ChatAnalystContext): number {
  if (typeof context === 'string') return context.length
  return JSON.stringify(context).length
}

export function buildChatAnalystScenario(fixture: ChatAnalystFixture): PatternScenario {
  const structuredInput = {
    query: fixture.userQuery,
    context: fixture.context,
    system_instruction: fixture.systemPrompt,
  }
  const contextLen = contextCharLength(fixture.context)
  const contextShape =
    typeof fixture.context === 'string' ? 'string' : `chat-message array (${fixture.context.length} turns)`

  return {
    id: fixture.id,
    name: fixture.name,
    kind: 'agent-run',
    category: 'Custom Fixtures',
    description: fixture.description,
    scenario: fixture.scenario,
    expectedBehavior:
      'Ingests a real chat-analyst LLM span (structured query/context/system_instruction) for manual scoring, baseline warm-up, or regression checks against production-shaped payloads.',
    expectedSignal: `Custom fixture — no detector target. Span: ${fixture.spanName}.`,
    expectedSignalOccurrence:
      'None required. Use Run → Signals / AI Score to inspect generation_quality metrics on this real payload.',
    verifyIn:
      'Observability → Runs (match run_id). Local mode: scores appear after run-sync. Inspect llm_node_scores for all seven GQ patterns — especially logical_contradiction when context is a chat-message array.',
    dashboardFields: [
      `agent_name = ${AGENT_NAME}`,
      `span.name = ${fixture.spanName}`,
      `step_kind = ${fixture.stepKind}`,
      `input.context shape = ${contextShape}`,
      'input = { query, context, system_instruction }',
      'output = analyst completion from production snapshot',
    ],
    build: (ctx: BuildContext) => {
      const metadata = createMetadata(ctx, AGENT_NAME, {
        'trodo.fixture': fixture.id,
        'trodo.analyst.step': fixture.stepKind,
      })

      return createTrace({
        metadata,
        input: structuredInput,
        output: fixture.output,
        spans: [
          createExecution({
            name: AGENT_NAME,
            durationMs: 2400,
            input: { query: fixture.userQuery },
            output: fixture.output,
          }),
          createLlmSpan({
            name: fixture.spanName,
            model: fixture.model || 'gpt-oss-120b',
            startOffsetMs: 20,
            durationMs: 2200,
            prompt: structuredInput,
            completion: fixture.output,
            inputTokens: Math.max(800, Math.round(contextLen / 4)),
            outputTokens: Math.max(80, Math.round(fixture.output.length / 4)),
            finishReason: 'stop',
            attributes: {
              'trodo.analyst.step': fixture.stepKind,
              'trodo.fixture': fixture.id,
              'trodo.fixture.context_shape':
                typeof fixture.context === 'string' ? 'string' : 'message_array',
            },
          }),
        ],
      })
    },
  }
}
