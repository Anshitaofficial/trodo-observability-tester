/**
 * INTENTIONAL BUG FIXTURE — calendar-agent tool `list_events`.
 *
 * Matches auth_failure seed (src/patterns/toolFailure/authFailure.ts):
 *   agent: calendar-agent
 *   tool:  list_events
 *   HTTP 401 / TokenExpiredError
 *
 * Defects (for RLM-2 codebase search):
 *   1. Reads a static/stale access token — never refreshes on 401.
 *   2. No try/catch around the Calendar API call (unhandled auth failure).
 */

const CALENDAR_EVENTS_URL =
  'https://calendar.googleapis.com/v3/calendars/primary/events'

export type ListEventsArgs = {
  calendar_id?: string
  date: string
}

/**
 * Agent tool: list_events
 *
 * BUG: stale bearer token + no refresh + no error handling → 401 under real use.
 */
export async function list_events(args: ListEventsArgs) {
  const calendarId = args.calendar_id ?? 'primary'

  // INTENTIONAL BUG: never refreshed; treated as permanently valid.
  const accessToken = process.env.GOOGLE_CALENDAR_ACCESS_TOKEN
    || 'ya29.stale-expired-token-for-rlm2-fixture'

  const url =
    `${CALENDAR_EVENTS_URL.replace('/primary/', `/${calendarId}/`)}`
    + `?timeMin=${encodeURIComponent(args.date + 'T00:00:00Z')}`
    + `&timeMax=${encodeURIComponent(args.date + 'T23:59:59Z')}`

  // INTENTIONAL BUG: no try/catch — auth/network errors surface unhandled.
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (res.status === 401 || res.status === 403) {
    // Still no refresh attempt — just throw the expired-token failure.
    throw new Error(
      `401 Unauthorized: OAuth access token expired at 2026-07-03T09:12:00Z`,
    )
  }

  if (!res.ok) {
    throw new Error(`Calendar API HTTP ${res.status}`)
  }

  return res.json()
}
