#!/usr/bin/env npx tsx
/**
 * Trigger all Custom Fixtures (production chat-analyst snapshots).
 *
 *   npm run trigger:custom
 */
import { config as dotenvConfig } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dir = dirname(fileURLToPath(import.meta.url))
dotenvConfig({ path: resolve(__dir, '..', '.env') })

async function main() {
  const { patternsByCategory } = await import('../src/patterns')
  const { triggerPattern } = await import('../src/services/trigger')
  const { config } = await import('../src/config')

  if (!config.localMode) {
    console.error('VITE_LOCAL_MODE must be true in .env — aborting.')
    process.exit(1)
  }

  const patterns = patternsByCategory('Custom Fixtures')
  console.log(`\nTriggering ${patterns.length} Custom Fixture scenarios\n`)

  for (const pattern of patterns) {
    console.log(`▶ ${pattern.name} (${pattern.id})`)
    const out = await triggerPattern(pattern)
    for (const log of out.logs) {
      const prefix = log.level === 'error' ? '  ✗' : log.level === 'success' ? '  ✓' : '  ·'
      console.log(`${prefix} ${log.message}`)
    }
    console.log(`  run_id: ${out.correlationId}\n`)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
