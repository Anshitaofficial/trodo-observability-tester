import { buildChatAnalystScenario } from './chatAnalystBuilder'
import networkErrorsFindings from './data/networkErrorsFindings.txt?raw'
import { FINAL_ANSWER_SYSTEM_PROMPT } from './data/finalAnswerSystemPrompt'

const USER_QUERY = 'count network analysis errors in last 30 days'

const OUTPUT = `Over the past 30 days, there have been 604 recorded network analysis errors.

[[table:task:2:step:0:rows:Network analysis error count]]`

export const networkErrorCount = buildChatAnalystScenario({
  id: 'custom-network-error-count',
  name: 'Network error count (final answer)',
  description:
    'Production chat-analyst FINAL step: report 604 network_error events in 30 days with table placeholder.',
  scenario:
    'After counting network_error events (604 in findings), the final-answer model states the headline number and embeds the trodo-table ref.',
  spanName: 'analyst.final.llm',
  stepKind: 'final',
  userQuery: USER_QUERY,
  systemPrompt: FINAL_ANSWER_SYSTEM_PROMPT,
  context: networkErrorsFindings,
  output: OUTPUT,
})
