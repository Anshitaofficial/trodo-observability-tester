/** rlm2-bench-v3-20260721 */
export async function bench_extract_links(args: { html: string; depth: number }) {
  const re = /<a href="([^"]+)"/g
  const out: string[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(args.html)) !== null) {
    out.push(m[1])
    if (args.depth > 0) {
      const child = await fetch(m[1])
      out.push(await child.text())
    }
  }
  return { links: out.length }
}
