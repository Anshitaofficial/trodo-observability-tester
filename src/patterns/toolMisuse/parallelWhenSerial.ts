import type { PatternScenario } from '../../types'
import {
  createExecution,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_misuse/parallel_when_serial.js
//
// Tier-1 heuristic (purely structural, no LLM). For each run, sorts tool
// spans by started_at and checks every (A, B) pair where B started before A
// ended (real time overlap). If a >=8-char substring of B's stringified
// `attributes.input` also appears in A's stringified `attributes.output`,
// that's a "serial violation" — B used (or should have waited for) a value
// A produced, but they ran in parallel. ONE violation pair is enough to
// qualify the run and write an occurrence.
//
// This means the earlier version of this scenario ("<<pending create_account>>"
// as a placeholder) could never actually trigger it — the detector does a
// literal substring match between A's real output and B's real args, not a
// narrative description of a dependency. Fixed here: B's args carry the EXACT
// account_id A's output produced, and B's start (700ms) falls strictly before
// A's end (460+900=1360ms), a genuine overlap.
export const parallelWhenSerial: PatternScenario = {
  id: 'parallel-when-serial',
  name: 'Parallel when serial',
  kind: 'agent-run',
  category: 'Tool Misuse',
  description:
    'Tool calls were issued in parallel that had a real data dependency — B started before A returned, yet B\'s arguments contain a value only A\'s output could have produced.',
  scenario:
    'An onboarding agent calls `create_account` (returns a fresh account_id) and `add_payment_method` (needs that same account_id). The agent dispatches both in parallel: `add_payment_method` starts 240ms into `create_account`\'s 900ms call — well before it returns — yet its arguments already contain the exact account_id `create_account` was about to produce.',
  expectedBehavior:
    "Trodo's parallel_when_serial heuristic (Tool Misuse, Tier-1, no LLM) sorts this run's tool spans by start time, finds add_payment_method started (700ms) before create_account ended (1360ms), and detects an 8+ character shared substring (the account_id) between create_account's output and add_payment_method's arguments — one violation pair qualifies the run and writes an occurrence immediately.",
  expectedSignal: 'Tool Misuse › Parallel when serial signal on the `onboarding-agent` run.',
  expectedSignalOccurrence:
    'One occurrence: add_payment_method (started 700ms) overlapped create_account (460-1360ms) and shared the account_id substring "acct_884209156".',
  verifyIn:
    "Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep (no threshold to gate a single run's occurrence). Issues → Tool Misuse → parallel_when_serial needs 3+ qualifying runs across users before it opens as an Issue.",
  dashboardFields: [
    'category = tool_misuse, pattern = parallel_when_serial',
    'create_account (A): started_at=460ms, ended_at=1360ms',
    'add_payment_method (B): started_at=700ms (< A.ended_at ⇒ overlap)',
    'shared substring: "acct_884209156" present in both A.attributes.output and B.attributes.input',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'onboarding-agent')
    const input = { query: 'Set up my account and add my credit card in one go.' }
    const output = 'Account created and payment method added.'
    // Literal shared value — the detector needs a real, matching substring
    // between A's output and B's args, not just a narratively-linked id.
    const accountId = 'acct_884209156'

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'onboarding-agent', durationMs: 1500, input, output }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 420,
          prompt: [{ role: 'user', content: input.query }],
          completion: {
            tool_calls: [{ name: 'create_account' }, { name: 'add_payment_method' }],
            parallel: true,
          },
          inputTokens: 165,
          outputTokens: 24,
          finishReason: 'tool_calls',
        }),
        // A: create_account — runs 460ms to 1360ms (900ms duration).
        createToolSpan({
          toolName: 'create_account',
          arguments: { email: 'sam@example.com' },
          result: { account_id: accountId, status: 'created' },
          httpMethod: 'POST',
          url: 'https://accounts.internal.acme.com/v1/accounts',
          httpStatus: 200,
          startOffsetMs: 460,
          durationMs: 900,
          status: 'ok',
          attributes: { 'trodo.tool.parallel_group': 'g1' },
        }),
        // B: add_payment_method — starts at 700ms, i.e. WHILE A is still
        // running (A doesn't end until 1360ms) — a genuine overlap — and
        // already references the account_id A's output produced.
        createToolSpan({
          toolName: 'add_payment_method',
          arguments: { account_id: accountId, card_token: 'tok_visa' },
          result: { payment_method_id: 'pm_1180' },
          httpMethod: 'POST',
          url: 'https://accounts.internal.acme.com/v1/payment-methods',
          httpStatus: 200,
          startOffsetMs: 700,
          durationMs: 500,
          status: 'ok',
          attributes: {
            'trodo.tool.parallel_group': 'g1',
            'trodo.tool.depends_on': 'create_account',
          },
        }),
      ],
    })
  },
}
