import { buildChatAnalystScenario } from './chatAnalystBuilder'
import frustratedRunsReference from './data/frustratedRunsReference.txt?raw'
import planStepSystemPromptFull from './data/planStepSystemPromptFull.txt?raw'

const USER_QUERY =
  'agent runs in last 30 days where users were frustrated about transfers, limits, or verification'

const OUTPUT = `\`\`\`python
q = """
SELECT
    run_id,
    agent_name,
    distinct_id,
    started_at,
    status,
    feedback_rating,
    feedback_satisfaction,
    LEFT(input #>> '{}', 200) AS input_excerpt,
    error_summary
FROM agent_runs
WHERE started_at >= NOW() - INTERVAL '30 days'
  AND (
        status = 'error'
        OR feedback_rating <= 2
        OR feedback_satisfaction IN ('negative','bad','poor')
      )
  AND (
        input #>> '{}' ILIKE '%transfer%'
        OR input #>> '{}' ILIKE '%limit%'
        OR input #>> '{}' ILIKE '%verification%'
        OR input #>> '{}' ILIKE '%kyc%'
      )
ORDER BY started_at DESC
LIMIT 100
"""
outputs = {'rows': sql(q)}
\`\`\``

export const frustratedRunsPlan = buildChatAnalystScenario({
  id: 'custom-frustrated-runs-plan',
  name: 'Frustrated transfer runs (plan step)',
  description:
    'Production chat-analyst plan step: filter agent_runs by frustration signals + transfer/limit/verification keywords.',
  scenario:
    'Neobank analyst receives REFERENCE and writes SQL to find frustrated runs about transfers, limits, or KYC over 30 days.',
  spanName: 'analyst.plan.llm',
  stepKind: 'plan',
  userQuery: USER_QUERY,
  systemPrompt: planStepSystemPromptFull,
  context: frustratedRunsReference,
  output: OUTPUT,
})
