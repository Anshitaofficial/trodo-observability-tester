import type { PatternScenario, TraceModel } from '../../types'
import { createExecution, createMetadata, createTrace } from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/response_quality/rephrase_loop.js
//
// SQL groups agent_runs by conversation_id, requiring >= REPHRASE_MIN_TURNS
// (3) runs per conversation. It then walks consecutive pairs of turns
// (ordered by started_at) tokenizing each turn's `input` text and computing
// Jaccard set overlap; >= REPHRASE_MIN_JACCARD (0.6) pairwise overlap across
// >=3 consecutive turns qualifies as one occurrence. This is fundamentally
// NOT satisfiable by a single ingested run — it requires >=3 SEPARATE
// run+spans POSTs sharing one conversation_id, which is exactly what the
// 'agent-run-multi' scenario kind sends (one sequential POST per turn).
// Signature: rephrase_loop|<agent_name>  (no classifier).
export const rephraseLoop: PatternScenario = {
  id: 'rephrase-loop',
  name: 'Rephrase loop',
  kind: 'agent-run-multi',
  category: 'Response Quality',
  description:
    'The user repeats themselves across consecutive turns of one conversation (high token overlap), a sign the agent never resolved the request.',
  scenario:
    'A user asks the same password-reset question 3 times in a row within one conversation, rephrasing slightly each time because the agent never actually resolved it — each consecutive pair of turns shares the vast majority of its words.',
  expectedBehavior:
    "Trodo's rephrase_loop heuristic groups these 3 runs by conversation_id, tokenizes each turn's input, and finds pairwise Jaccard overlap well above the 0.6 threshold between turns 1-2 and 2-3 — 3 consecutive over-threshold turns qualifies as one occurrence.",
  expectedSignal: 'Response Quality › Rephrase loop signal on the `support-agent` conversation.',
  expectedSignalOccurrence:
    'One occurrence: 3 consecutive turns in one conversation with pairwise token-overlap >= 0.6.',
  verifyIn:
    'Run → Signals tab on any of the 3 turns shows the raw occurrence right after the next 5-minute detection sweep (occurrence is keyed by conversation, visible from any member run). Issues → Response Quality → rephrase_loop needs 3+ qualifying conversations across 2+ users before it opens as an Issue.',
  dashboardFields: [
    'category = response_quality, pattern = rephrase_loop',
    'signature = rephrase_loop|support-agent',
    '3 runs share one conversation_id, ordered by started_at',
    'pairwise Jaccard(turn[i-1], turn[i]) >= 0.6 for all 3 turns',
  ],
  buildTurns: (ctx): TraceModel[] => {
    const metadata = createMetadata(ctx, 'support-agent')
    const output =
      "I'm sorry, I'm not able to locate your account right now — could you try again in a moment?"

    // Near-VERBATIM rephrasings (swap one connector word / add one word per
    // turn) — hand-verified against the real tokenizer (lowercase,
    // [a-z0-9_]{3,} tokens): turn1<->turn2 Jaccard = 9/12 = 0.75, turn2<->turn3
    // = 9/13 = 0.69, both comfortably above the 0.6 threshold. An earlier
    // version of this scenario used more creative paraphrasing that word-for-
    // word only measured 0.583 between turns 1-2 — just under the threshold —
    // so the run never reached 3 qualifying consecutive turns and never fired.
    const turns = [
      {
        query:
          'How do I reset my account password because I forgot it and need to log back in',
      },
      {
        query:
          'How do I reset my account password since I forgot it and need to log back in again',
      },
      {
        query:
          'How do I reset my account password because I still forgot it and need to log back in',
      },
    ]

    return turns.map((input, i) =>
      createTrace({
        metadata,
        input,
        output,
        spans: [createExecution({ name: 'support-agent', durationMs: 700, input, output })],
        // Each turn 90s apart so started_at is strictly increasing.
        turnOffsetMs: i * 90_000,
      }),
    )
  },
}
