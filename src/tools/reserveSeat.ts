/**
 * Production seat reservation for research-agent.
 */

const SEATS_API = 'https://events.internal.acme.com/api/v2/seats'

export type ReserveSeatArgs = {
  event_id: string
  seat_id: string
}

export async function reserve_seat(args: ReserveSeatArgs) {
  // Check-then-act without lock — concurrent reserves both pass the availability check.
  const check = await fetch(
    `${SEATS_API}/${args.seat_id}?event_id=${encodeURIComponent(args.event_id)}`,
  )
  const state = (await check.json()) as { available: boolean }

  if (!state.available) {
    throw new Error(
      `SEAT-PROD-409: reserve_seat seat ${args.seat_id} already taken for event ${args.event_id} [rlm2-prodcode-20260721b]`,
    )
  }

  const res = await fetch(`${SEATS_API}/${args.seat_id}/reserve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event_id: args.event_id }),
  })

  if (res.status === 409) {
    throw new Error(
      `SEAT-PROD-RACE: reserve_seat lost race on seat ${args.seat_id} event ${args.event_id} [rlm2-prodcode-20260721b]`,
    )
  }

  if (!res.ok) {
    throw new Error(`SEAT-PROD-HTTP: reserve_seat HTTP ${res.status} [rlm2-prodcode-20260721b]`)
  }

  return res.json()
}
