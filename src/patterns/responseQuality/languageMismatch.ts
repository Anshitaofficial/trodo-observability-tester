import type { PatternScenario } from '../../types'
import {
  createExecution,
  createLlmSpan,
  createMetadata,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/response_quality/language_mismatch.js
//
// SQL: agent_runs WHERE input IS NOT NULL AND length(input::text) > 20
//   AND output IS NOT NULL AND length(output::text) > 20
//
// This is a RUN-level detector (reads agent_runs.input/output directly, no
// spans involved) — single run is sufficient, no multi-turn requirement.
// dominantScript() counts Unicode-block matches over the first 2000 chars of
// extracted text; a script "wins" only if it covers >=30% of non-whitespace
// chars (SCRIPT_THRESHOLD). Qualifies when both scripts are recognised
// (neither is 'other') AND they differ. An earlier version of this scenario
// used English->French — both resolve to the SAME 'latin' script bucket
// (French uses Latin-range diacritics), so it would NEVER have triggered.
// Fixed: English (latin) -> Chinese (cjk), which are genuinely distinct
// buckets in SCRIPT_RANGES.
// Signature: language_mismatch|<agent_name>  (no classifier).
export const languageMismatch: PatternScenario = {
  id: 'language-mismatch',
  name: 'Language mismatch',
  kind: 'agent-run',
  category: 'Response Quality',
  description: 'The agent replies in a different Unicode script than the user wrote in.',
  scenario:
    'The user asks a password-reset question entirely in English (Latin script). The agent replies entirely in Chinese (CJK script) — a completely different script family, not just a different language sharing the same alphabet.',
  expectedBehavior:
    "Trodo's language_mismatch heuristic computes the dominant Unicode script of `input` (latin, ~100%) and `output` (cjk, ~100%) — both clear a 30% dominance threshold and differ, so this run qualifies immediately. No spans or embeddings involved.",
  expectedSignal: 'Response Quality › Language mismatch signal on the `assistant` run.',
  expectedSignalOccurrence: 'One occurrence: English question answered entirely in Chinese.',
  verifyIn:
    'Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep. Issues → Response Quality → language_mismatch needs 3+ qualifying runs across 2+ users before it opens as an Issue.',
  dashboardFields: [
    'category = response_quality, pattern = language_mismatch',
    'signature = language_mismatch|assistant',
    'input dominant script = latin, output dominant script = cjk',
    'input/output both > 20 chars raw JSON length',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'assistant')
    const input = {
      query:
        'Can you tell me how to reset my password? I forgot it after the last update and need help urgently.',
    }
    // Entirely Chinese (CJK) — no Latin characters at all, so the 30%
    // dominance threshold is trivially cleared for the 'cjk' bucket.
    const output =
      '您可以在设置页面重置密码。请点击安全选项卡,然后选择忘记密码的链接,系统会向您的邮箱发送一个验证码,输入验证码后即可设置新密码。'

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'assistant', durationMs: 900, input, output }),
        createLlmSpan({
          model: 'gpt-4o',
          startOffsetMs: 15,
          durationMs: 820,
          prompt: [{ role: 'user', content: input.query }],
          completion: output,
          inputTokens: 180,
          outputTokens: 64,
          finishReason: 'stop',
        }),
      ],
    })
  },
}
