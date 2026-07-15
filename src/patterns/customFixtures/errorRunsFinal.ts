import { buildChatAnalystScenario } from './chatAnalystBuilder'
import errorRunsFindings from './data/errorRunsFindings.txt?raw'
import { FINAL_ANSWER_SYSTEM_PROMPT } from './data/finalAnswerSystemPrompt'

const USER_QUERY =
  'Show the last 20 agent runs with status error. Include the time it started at, and ended at'

const OUTPUT = `The following table lists the 20 most recent agent runs that resulted in an error, ordered by their start time. Each entry includes the associated agent, the user involved, the execution window, and a summary of the failure.

[[table:task:1:step:0:rows:Recent agent error runs]]`

export const errorRunsFinal = buildChatAnalystScenario({
  id: 'custom-error-runs-final',
  name: 'Error runs list (final answer)',
  description:
    'Production chat-analyst FINAL step: synthesize last 20 error runs into prose + trodo-table placeholder.',
  scenario:
    'After SQL gathered 20 error runs, the final-answer model writes summary prose and embeds [[table:task:1:step:0:rows:…]].',
  spanName: 'analyst.final.llm',
  stepKind: 'final',
  userQuery: USER_QUERY,
  systemPrompt: FINAL_ANSWER_SYSTEM_PROMPT,
  context: errorRunsFindings,
  output: OUTPUT,
})
