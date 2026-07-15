#!/usr/bin/env npx tsx
/**
 * Trigger every Generation Quality scenario through the real tester pipeline:
 *   build → POST /ingest (Vite proxy → localhost:8001) → POST /local-api/run-sync
 *
 *   npm run trigger:gq
 */
import { config as dotenvConfig } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeFileSync } from 'node:fs'

const __dir = dirname(fileURLToPath(import.meta.url))
dotenvConfig({ path: resolve(__dir, '..', '.env') })

const NEEDS_EMBED = new Set([
  'contextual-grounding',
  'semantic-echo',
  'logical-contradiction',
])

async function main() {
  const { patternsByCategory } = await import('../src/patterns')
  const { triggerPattern } = await import('../src/services/trigger')
  const { config } = await import('../src/config')

  if (!config.localMode) {
    console.error('VITE_LOCAL_MODE must be true in .env — aborting.')
    process.exit(1)
  }

  const patterns = patternsByCategory('Generation Quality')
  console.log(`\nTriggering ${patterns.length} Generation Quality scenarios via tester pipeline`)
  console.log(`  ingest: ${config.ingestPath}`)
  console.log(`  detect: ${config.localDetectPath}\n`)

  const results: Array<{
    id: string
    name: string
    runId: string
    status: string
    latencyMs: number | null
  }> = []

  for (const pattern of patterns) {
    console.log(`▶ ${pattern.name} (${pattern.id})`)
    const out = await triggerPattern(pattern)
    results.push({
      id: pattern.id,
      name: pattern.name,
      runId: out.correlationId,
      status: out.record.status,
      latencyMs: out.record.latencyMs,
    })
    for (const log of out.logs) {
      const prefix = log.level === 'error' ? '  ✗' : log.level === 'success' ? '  ✓' : '  ·'
      console.log(`${prefix} ${log.message}`)
    }
    if (NEEDS_EMBED.has(pattern.id)) {
      console.log('  · (embeddings + NLI used for scoring)')
    }
    console.log('')
  }

  console.log('── Summary ──')
  for (const r of results) {
    console.log(`  ${r.status === 'accepted' ? '✓' : '✗'} ${r.id} → run ${r.runId}`)
  }

  const outPath = resolve(__dir, '.gq-run-ids.json')
  writeFileSync(outPath, JSON.stringify(results, null, 2))
  console.log(`\nWrote ${outPath}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
