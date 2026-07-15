#!/usr/bin/env tsx
/**
 * CLI: high-volume bucket-hot seed for one pattern.
 *
 *   npm run seed:bucket-hot -- hard-failure
 *   npm run seed:bucket-hot -- rage-click-hot --users=4 --per-user=3
 */
import 'dotenv/config'
import { PATTERNS } from '../src/patterns'
import { recommendedSeedVolume } from '../src/data/bucketHotThresholds'
import { seedBucketHot } from '../src/services/bucketHotSeed'

const args = process.argv.slice(2)
const patternArg = args.find((a) => !a.startsWith('--'))
const usersArg = args.find((a) => a.startsWith('--users='))
const perUserArg = args.find((a) => a.startsWith('--per-user='))

const patternId = patternArg ?? 'hard-failure'
const pattern = PATTERNS.find((p) => p.id === patternId)
if (!pattern || pattern.category === 'Custom Fixtures') {
  console.error(`Unknown or unsupported pattern: ${patternId}`)
  process.exit(1)
}

const rec = recommendedSeedVolume(pattern.id)
const distinctUsers = usersArg ? parseInt(usersArg.split('=')[1], 10) : rec.distinctUsers
const ingestsPerUser = perUserArg ? parseInt(perUserArg.split('=')[1], 10) : rec.ingestsPerUser

console.log(`Bucket-hot seed: ${pattern.name} (${pattern.id})`)
console.log(`  users=${distinctUsers}  per-user=${ingestsPerUser}  total=${distinctUsers * ingestsPerUser}`)
console.log(`  threshold: ${rec.threshold.minOccurrences} occ / ${rec.threshold.minUsers} users\n`)

const result = await seedBucketHot({
  pattern,
  distinctUsers,
  ingestsPerUser,
  delayMs: 40,
  onProgress: (p) => {
    if (p.phase === 'ingesting' && p.ingested % 5 === 0) {
      process.stdout.write(`\r  ingest ${p.ingested}/${p.targetIngests}…`)
    }
  },
})

console.log(`\n\nPhase: ${result.progress.phase}`)
console.log(`Message: ${result.progress.message}`)
if (result.pipeline) {
  console.log(`Occurrences written: ${result.pipeline.occurrencesWritten}`)
  console.log(`Signatures evaluated: ${result.pipeline.signaturesEvaluated}`)
  console.log(`Firings: ${result.pipeline.firingsCount}`)
  for (const e of result.pipeline.evaluations) {
    console.log(`  ${e.fired ? '🔥' : '○'} ${e.signature_text} (occ=${e.occ_count} users=${e.user_count})`)
  }
}

process.exit(result.progress.phase === 'done' ? 0 : 1)
