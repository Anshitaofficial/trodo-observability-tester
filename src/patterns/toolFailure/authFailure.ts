import type { PatternScenario } from '../../types'
import {
  createExecution,
  createFailure,
  createLlmSpan,
  createMetadata,
  createToolSpan,
  createTrace,
} from '../../payloads/builders'

// Live detector: backend/services/issues/patterns/tool_failure/auth_failure.js
// SQL qualifies on status_code IN ('401','403') OR AUTH_MESSAGE_REGEX (and
// excludes rows that also match the hard_failure/validation_failure regexes).
// Signature: auth_failure|<tool>  (no classifier — auth_kind is payload
// evidence only, not part of the signature).
export const authFailure: PatternScenario = {
  id: 'auth-failure',
  name: 'Auth failure',
  kind: 'agent-run',
  category: 'Tool Failure',
  description: 'HTTP 401 / 403 from a tool — expired, missing, or invalid credentials/tokens.',
  scenario:
    'A calendar agent calls `list_events`, but the OAuth access token has expired. The Calendar API responds 401 Unauthorized with "token expired".',
  expectedBehavior:
    "Trodo's auth_failure SQL detector qualifies on status_code=401 (as a string) — expired_token is the auth_kind evidence extracted from the message, though it doesn't ride in the signature.",
  expectedSignal: 'Tool Failure › Auth failure signal for tool `list_events`.',
  expectedSignalOccurrence:
    'One occurrence: list_events returned HTTP 401 (TokenExpiredError).',
  verifyIn:
    'Run → Signals tab shows the raw occurrence right after the next 5-minute detection sweep. Issues → Tool Failure → auth_failure needs 3+ qualifying runs across users before it opens as an Issue.',
  dashboardFields: [
    'category = tool_failure, pattern = auth_failure',
    'signature = auth_failure|list_events',
    'tool_name = list_events, status_code = "401"',
    'error_type = TokenExpiredError (auth_kind: expired_token, evidence only)',
  ],
  build: (ctx) => {
    const metadata = createMetadata(ctx, 'calendar-agent')
    const input = { query: 'What meetings do I have on Thursday?' }
    const output =
      'I could not access your calendar — your connection appears to have expired. Please reconnect your calendar.'
    const args = { calendar_id: 'primary', date: '2026-07-09' }

    return createTrace({
      metadata,
      input,
      output,
      spans: [
        createExecution({ name: 'calendar-agent', durationMs: 800, input, output }),
        createLlmSpan({
          model: 'gpt-4o-mini',
          startOffsetMs: 15,
          durationMs: 380,
          prompt: [{ role: 'user', content: input.query }],
          completion: { tool_calls: [{ name: 'list_events', arguments: args }] },
          inputTokens: 150,
          outputTokens: 18,
          finishReason: 'tool_calls',
        }),
        createToolSpan({
          toolName: 'list_events',
          arguments: args,
          httpMethod: 'GET',
          url: 'https://calendar.googleapis.com/v3/calendars/primary/events',
          httpStatus: 401,
          startOffsetMs: 420,
          durationMs: 160,
          failure: createFailure({
            errorType: '401',
            exceptionType: 'TokenExpiredError',
            message: '401 Unauthorized: OAuth access token expired at 2026-07-03T09:12:00Z',
            httpStatus: 401,
            stacktrace:
              'TokenExpiredError: 401 Unauthorized\n'
              + '    at list_events (fixtures/buggy-agents/calendar-agent/tools/list_events.ts:44)\n',
          }),
        }),
      ],
    })
  },
}
