import { buildChatAnalystScenario } from './chatAnalystBuilder'
import neobankReference from './data/neobankReference.txt?raw'
import { PLAN_STEP_SYSTEM_PROMPT } from './data/planStepSystemPrompt'

const USER_QUERY =
  'What are the top 20 URLs with the most rage clicks in the last 30 days? Show URL, rage click count, and rage-click density if you have it.'

const OUTPUT = `\`\`\`python
q = """
SELECT
    current_url AS url,
    count(*) FILTER (WHERE event_name = 'rage_click') AS rage_clicks,
    count(*) FILTER (WHERE event_name = 'page_view') AS page_views,
    CASE
        WHEN count(*) FILTER (WHERE event_name = 'page_view') > 0
        THEN (count(*) FILTER (WHERE event_name = 'rage_click'))::float
             / count(*) FILTER (WHERE event_name = 'page_view')
        ELSE NULL
    END AS rage_click_density
FROM events
WHERE timestamp >= NOW() - INTERVAL '30 days'
  AND event_name IN ('rage_click', 'page_view')
GROUP BY 1
HAVING count(*) FILTER (WHERE event_name = 'rage_click') > 0
ORDER BY rage_clicks DESC
LIMIT 20
"""
outputs = {'rows': sql(q)}
\`\`\``

export const rageClicksTopUrls = buildChatAnalystScenario({
  id: 'custom-rage-clicks-top-urls',
  name: 'Rage clicks top URLs (plan step)',
  description:
    'Production chat-analyst plan step: user asks for top rage-click URLs; model emits SQL grouped by current_url with density.',
  scenario:
    'Neobank workspace analyst receives the full data-dictionary REFERENCE and writes a SQL query for top-20 rage-click URLs with density over 30 days.',
  spanName: 'analyst.plan.llm',
  stepKind: 'plan',
  userQuery: USER_QUERY,
  systemPrompt: PLAN_STEP_SYSTEM_PROMPT,
  context: neobankReference,
  output: OUTPUT,
})
