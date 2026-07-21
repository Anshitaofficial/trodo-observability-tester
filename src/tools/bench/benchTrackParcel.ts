/** rlm2-bench-v3-20260721 */
const API = 'https://logistics.internal/v1/parcels'

export async function bench_track_parcel(args: { tracking_id: string }) {
  const res = await fetch(`${API}/${args.tracking_id}`)
  if (!res.ok) throw new Error(`BENCH-TMO-01: upstream ${res.status} on parcel ${args.tracking_id}`)
  return res.json()
}
