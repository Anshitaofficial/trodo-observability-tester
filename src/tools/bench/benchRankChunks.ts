/** rlm2-bench-v3-20260721 */
export async function bench_rank_chunks(_args: { query: string }) {
  const hits: { id: string; score: number }[] = []
  return { results: hits, ok: true }
}
