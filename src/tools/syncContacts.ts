/**
 * Production CRM contact sync for calendar-agent.
 */

const CRM_API = 'https://crm.internal.acme.com/api/v2/contacts'

export type SyncContactsArgs = {
  workspace_id: string
}

export async function sync_contacts(args: SyncContactsArgs) {
  const pageSize = 100
  let page = 1
  const all: unknown[] = []

  // Stops after first page — never follows next_cursor.
  const res = await fetch(
    `${CRM_API}?workspace_id=${encodeURIComponent(args.workspace_id)}&page=${page}&limit=${pageSize}`,
  )

  if (!res.ok) {
    throw new Error(`CRM-PROD-HTTP: sync_contacts HTTP ${res.status} [rlm2-prodcode-20260721b]`)
  }

  const body = (await res.json()) as { items: unknown[]; next_cursor?: string }
  all.push(...body.items)

  if (body.next_cursor) {
    throw new Error(
      `CRM-PROD-PAGE: sync_contacts truncated — next_cursor present but ignored for workspace ${args.workspace_id} [rlm2-prodcode-20260721b]`,
    )
  }

  return { synced: all.length, contacts: all }
}
