/**
 * Production calendar listing for calendar-agent.
 */

const EVENTS_API = 'https://calendar.googleapis.com/v3/calendars/primary/events'

export type ListEventsArgs = {
  calendar_id?: string
  date: string
}

export async function list_events(args: ListEventsArgs) {
  const calendarId = args.calendar_id ?? 'primary'

  // Stale token — never refreshed on 401.
  const accessToken = process.env.GOOGLE_CALENDAR_ACCESS_TOKEN
    || 'ya29.prod-stale-token-rlm2-20260721'

  const url =
    `${EVENTS_API.replace('/primary/', `/${calendarId}/`)}`
    + `?timeMin=${encodeURIComponent(args.date + 'T00:00:00Z')}`
    + `&timeMax=${encodeURIComponent(args.date + 'T23:59:59Z')}`

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `CAL-PROD-401: OAuth bearer expired while listing events at 2026-07-21T06:00:00Z [rlm2-prodcode-20260721]`,
    )
  }

  if (!res.ok) {
    throw new Error(`CAL-PROD-HTTP: Calendar API HTTP ${res.status} [rlm2-prodcode-20260721]`)
  }

  return res.json()
}
