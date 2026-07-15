import { buildChatAnalystScenario } from './chatAnalystBuilder'
import frustratedRunsFollowUpContext from './data/frustratedRunsFollowUpContext.txt?raw'
import planStepSystemPromptFull from './data/planStepSystemPromptFull.txt?raw'

const USER_QUERY =
  'agent runs in last 30 days where users were frustrated about transfers, limits, or verification'

const OUTPUT = `\`\`\`python
from collections import Counter

rows = state_rows('rows')
total = len(rows)

agent_counts = Counter(row['agent_name'] for row in rows)
status_counts = Counter(row['status'] for row in rows)
rating_counts = Counter(row.get('feedback_rating') for row in rows if row.get('feedback_rating') is not None)
satisfaction_counts = Counter(row.get('feedback_satisfaction') for row in rows if row.get('feedback_satisfaction') is not None)
error_summary_counts = Counter(row.get('error_summary') for row in rows if row.get('error_summary'))

# Top 5 error summaries
top_errors = error_summary_counts.most_common(5)

# Count low rating (<=2)
low_rating = sum(1 for row in rows if row.get('feedback_rating') is not None and row['feedback_rating'] <= 2)
# Count negative satisfaction
neg_satisfaction = sum(1 for row in rows if row.get('feedback_satisfaction') in ('negative','bad','poor'))

summary = {
    'total_runs': total,
    'runs_by_agent': dict(agent_counts),
    'runs_by_status': dict(status_counts),
    'feedback_rating_distribution': dict(rating_counts),
    'feedback_satisfaction_distribution': dict(satisfaction_counts),
    'low_rating_count': low_rating,
    'negative_satisfaction_count': neg_satisfaction,
    'top_error_summaries': [{'error_summary': err, 'count': cnt} for err, cnt in top_errors],
}
outputs = {'summary': summary}
\`\`\``

export const frustratedRunsAggregate = buildChatAnalystScenario({
  id: 'custom-frustrated-runs-aggregate',
  name: 'Frustrated transfer runs (aggregate step)',
  description:
    'Production chat-analyst follow-up: after 100-row SQL result, model aggregates counts by agent, status, and error summary.',
  scenario:
    'Multi-turn continuation with observed output preview; analyst computes Python summary from state_rows("rows").',
  spanName: 'analyst.plan.llm',
  stepKind: 'plan',
  userQuery: USER_QUERY,
  systemPrompt: planStepSystemPromptFull,
  context: frustratedRunsFollowUpContext,
  output: OUTPUT,
})
