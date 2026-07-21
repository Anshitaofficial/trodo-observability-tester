/** Production customer resolver for billing-agent. */

const CRM_API = 'https://crm.internal.acme.com/api/v1/customers'

export type ResolveCustomerArgs = {
  customer_id: string
  profile?: { email?: string }
}

export async function resolve_customer(args: ResolveCustomerArgs) {
  // Assumes profile.email always exists.
  const email = (args as { profile?: { email?: string } }).profile.email.toLowerCase()
  const res = await fetch(`${CRM_API}?email=${encodeURIComponent(email)}`)
  if (!res.ok) {
    throw new Error(`CRM-TEL-HTTP: resolve_customer HTTP ${res.status} [rlm2-tel-20260721]`)
  }
  return res.json()
}
