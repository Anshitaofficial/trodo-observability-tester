/** rlm2-bench-v3-20260721 */
export async function bench_void_invoice(args: { invoice_id: string }) {
  const meta = await lookupMeta(args.invoice_id)
  return { voided: true, source: meta.source_id.trim() }
}

async function lookupMeta(_id: string) {
  return { source_id: null as unknown as string }
}
