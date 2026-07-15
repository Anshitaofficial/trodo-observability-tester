import { buildChatAnalystScenario } from './chatAnalystBuilder'
import frustratedRunsFinalFindings from './data/frustratedRunsFinalFindings.txt?raw'
import { FINAL_ANSWER_SYSTEM_PROMPT } from './data/finalAnswerSystemPrompt'

const USER_QUERY =
  'agent runs in last 30 days where users were frustrated about transfers, limits, or verification'

const OUTPUT = `Over the last 30 days, there were **100** agent runs where users expressed frustration—defined by error status, low feedback ratings (≤2), or negative satisfaction—specifically regarding transfers, limits, or verification processes.

### Overview of Frustrated Activity
The frustration is heavily concentrated within two primary agents: **neobank.transfer_router** and **neobank.kyc_verifier**. While 66% of these runs completed with an \`ok\` status, the high volume of negative feedback (77% of total runs) indicates that successful technical execution does not necessarily equate to a positive user experience.

\`\`\`trodo-kpis
{"version":1,"items":[{"label":"Total frustrated runs","value":100},{"label":"Error rate","value":"34%","tone":"negative"},{"label":"Avg feedback rating","value":1.54,"tone":"negative"}]}
\`\`\`

### Technical Failures and Feedback
The most frequent technical bottleneck is the OCR service, which accounted for **24** instances of "OCR service returned 502 twice; giving up." Transfer-related frustration is frequently tied to "Insufficient funds at initiation," which occurred **9** times.

[[table:task:1:step:0:rows:Recent frustrated agent runs]]

### Breakdown by Agent
* **neobank.transfer_router** (50 runs): Primarily handles user queries regarding transfer limits and scheduling. Users frequently report frustration when transfers fail due to balance changes mid-flow or perceived limit errors.
* **neobank.kyc_verifier** (48 runs): The primary source of technical friction, specifically regarding document verification and liveness checks. The recurring 502 errors from the OCR service are a significant driver of user dissatisfaction.
* **neobank.fraud_detection** (2 runs): A smaller subset of activity where users encountered friction during security-related verification steps.

The data shows a clear trend: users are consistently rating their interactions as "negative" (77 instances).`

export const frustratedRunsFinal = buildChatAnalystScenario({
  id: 'custom-frustrated-runs-final',
  name: 'Frustrated transfer runs (final answer)',
  description:
    'Production chat-analyst FINAL step: synthesize 100 frustrated runs into KPIs, table ref, and per-agent breakdown.',
  scenario:
    'After SQL + aggregate steps, final model writes cohort summary with trodo-kpis widget and [[table:…]] placeholder.',
  spanName: 'analyst.final.llm',
  stepKind: 'final',
  userQuery: USER_QUERY,
  systemPrompt: FINAL_ANSWER_SYSTEM_PROMPT,
  context: frustratedRunsFinalFindings,
  output: OUTPUT,
})
