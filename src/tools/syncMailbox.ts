/** Production mailbox sync for calendar-agent. */

const MAIL_API = 'https://mail.googleapis.com/gmail/v1/users/me/messages'

export type SyncMailboxArgs = { label: string }

export async function sync_mailbox(args: SyncMailboxArgs) {
  // Stale bearer — never refreshed on 401.
  const token = process.env.GMAIL_ACCESS_TOKEN || 'ya29.tel-stale-mailbox-20260721'
  const res = await fetch(`${MAIL_API}?labelIds=${encodeURIComponent(args.label)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `MAIL-TEL-401: OAuth bearer rejected while syncing mailbox label=${args.label} [rlm2-tel-20260721]`,
    )
  }
  if (!res.ok) throw new Error(`MAIL-TEL-HTTP: sync_mailbox HTTP ${res.status} [rlm2-tel-20260721]`)
  return res.json()
}
