/** rlm2-bench-v3-20260721 */
export async function bench_export_csv(args: { rows: Record<string, string>[] }) {
  if (!args.rows.length) throw new Error('BENCH-CSV-21: export refused empty ledger')
  return { csv: 'id\n' + args.rows.map((r) => r.id).join('\n') }
}
