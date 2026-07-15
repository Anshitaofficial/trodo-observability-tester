import { buildChatAnalystScenario } from './chatAnalystBuilder'
import planStepSystemPromptFull from './data/planStepSystemPromptFull.txt?raw'

/**
 * Production-shaped plan.llm fixture: `input.context` is a chat-message ARRAY
 * (REFERENCE → prior assistant code → observed output), not a plain string.
 * Use this to verify logical_contradiction / contextText array coercion.
 */

const USER_QUERY = 'what is the retention rate in last 30 days'

const REFERENCE = `REFERENCE (data dictionary, this team's vocabulary, prior solutions — use these exact names; if a name isn't here, query to discover it): DATA DICTIONARY — events(event_name, timestamp, distinct_id), agent_runs(run_id, agent_name, status, started_at, distinct_id), agent_spans(span_id, run_id, name, kind, status). Tools: retention(start_event, return_event, time_range=...), funnel(steps=..., time_range=...), sql(query). Event catalog includes: agent_run_opened, sign_up_completed, subscription_started, user_registered.`

const PRIOR_ASSISTANT = `q = """
SELECT DISTINCT event_name
FROM events
WHERE timestamp >= NOW() - INTERVAL '30 days'
ORDER BY event_name
"""
outputs = {'event_names': sql(q)}`

const OBSERVED = `Observed output (state now has: 'event_names' — read any by its EXACT name): 'event_names': [{"event_name":"agent_run_opened"},{"event_name":"sign_up_completed"},{"event_name":"subscription_started"},{"event_name":"user_registered"}]`

const OUTPUT = `# Retention: users who completed sign-up and later started a subscription,
# measured over the last 30 days.
data = retention(
    start_event="sign_up_completed",
    return_event="subscription_started",
    time_range="30D",
)

# The tool returns a list of rows with cohort size and retained count/percentage.
outputs = {"retention_30d": data.get("rows", [])}`

export const retentionPlanArrayContext = buildChatAnalystScenario({
  id: 'custom-retention-plan-array-context',
  name: 'Retention plan (array context)',
  description:
    'Production plan.llm shape: context is [{role,content},…] (REFERENCE + prior step + observed output). Tests that logical_contradiction scores instead of SKIP missing_context.',
  scenario:
    'Chat analyst plan step asks for 30-day retention after discovering event names; context is a multi-turn message array like production.',
  spanName: 'plan.llm',
  stepKind: 'plan',
  userQuery: USER_QUERY,
  systemPrompt: planStepSystemPromptFull,
  context: [
    { role: 'user', content: REFERENCE },
    { role: 'assistant', content: PRIOR_ASSISTANT },
    { role: 'user', content: OBSERVED },
  ],
  output: OUTPUT,
  model: 'gpt-oss-120b',
})
