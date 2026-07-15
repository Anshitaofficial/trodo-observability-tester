#!/usr/bin/env tsx
/**
 * Comprehensive E2E validation using trodo-observability-tester fixtures.
 *
 * For each detector pattern (excludes Custom Fixtures):
 *   1. Smoke ingest (single occurrence payload)
 *   2. Bucket-hot volume seed + run-pipeline (detect → evaluate → firings)
 *
 * Writes manifest JSON for backend verification script.
 *
 * Usage:
 *   cd trodo-observability-tester
 *   npm run validate:e2e
 *   npm run validate:e2e -- --pattern=hard-failure
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DETECTOR_PATTERNS } from '../src/patterns/detectorPatterns'
import { config } from '../src/config'
import { recommendedSeedVolume } from '../src/data/bucketHotThresholds'
import {
  ingestPatternOnce,
  makeSeedContext,
  patternCategorySlug,
  patternSlug,
} from '../src/services/trigger'
import { seedBucketHot } from '../src/services/bucketHotSeed'

const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const MANIFEST_PATH = path.join(
  SCRIPT_DIR,
  `.e2e-validation-${RUN_ID}.json`,
)

const patternFilter = process.argv.find((a) => a.startsWith('--pattern='))?.split('=')[1]

const DETECTOR_PATTERNS_FILTERED = DETECTOR_PATTERNS.filter(
  (p) => !patternFilter || p.id === patternFilter,
)

interface PatternResult {
  id: string
  name: string
  category: string
  categorySlug: string
  patternSlug: string
  kind: string
  smoke: { status: string; requestCount: number }
  volume: {
    ingested: number
    accepted: number
    rejected: number
    distinctUsers: number
    occurrencesWritten: number | null
    signaturesEvaluated: number | null
    firingsCount: number | null
    firedSignatures: string[]
    evaluations: Array<{
      signature_text: string
      fired: boolean
      reason: string | null
      occ_count: number
      user_count: number
    }>
  }
  warmup?: {
    ingested: number
    accepted: number
    rejected: number
    mode: 'baseline'
  }
  outlierInject?: {
    ingested: number
    accepted: number
    rejected: number
    mode: 'outlier'
  }
  error?: string
}

const SPECIAL_PREP: Record<string, {
  warmupIngests: number
  outlierIngests: number
}> = {
  // DGI baseline warm-up for trajectory_confabulation (>= 5 samples / node).
  'trajectory-confabulation': { warmupIngests: 6, outlierIngests: 4 },
  // latency_outlier requires >= 50 successful calls before outlier qualification.
  'latency-outlier': { warmupIngests: 55, outlierIngests: 1 },
}

async function runWarmupIfNeeded(pattern: (typeof DETECTOR_PATTERNS_FILTERED)[number]) {
  const prep = SPECIAL_PREP[pattern.id]
  if (!prep) return { warmup: null, outlierInject: null }

  let warmAccepted = 0
  let warmRejected = 0

  for (let i = 0; i < prep.warmupIngests; i++) {
    const userIndex = i % 6
    const ctx = makeSeedContext(userIndex, 10_000 + i, { syntheticMode: 'baseline' })
    // eslint-disable-next-line no-await-in-loop
    const ingest = await ingestPatternOnce(pattern, ctx)
    if (ingest.status === 'accepted') warmAccepted += 1
    else warmRejected += 1
    if ((i + 1) % 10 === 0 || i + 1 === prep.warmupIngests) {
      process.stdout.write(`\r  warmup: ${i + 1}/${prep.warmupIngests} (${warmAccepted} accepted)          `)
    }
  }
  process.stdout.write('\n')

  let outAccepted = 0
  let outRejected = 0
  for (let i = 0; i < prep.outlierIngests; i++) {
    const userIndex = i % 4
    const ctx = makeSeedContext(userIndex, 20_000 + i, { syntheticMode: 'outlier' })
    // eslint-disable-next-line no-await-in-loop
    const ingest = await ingestPatternOnce(pattern, ctx)
    if (ingest.status === 'accepted') outAccepted += 1
    else outRejected += 1
    process.stdout.write(`\r  outlier inject: ${i + 1}/${prep.outlierIngests} (${outAccepted} accepted)          `)
  }
  process.stdout.write('\n')

  return {
    warmup: {
      ingested: prep.warmupIngests,
      accepted: warmAccepted,
      rejected: warmRejected,
      mode: 'baseline' as const,
    },
    outlierInject: {
      ingested: prep.outlierIngests,
      accepted: outAccepted,
      rejected: outRejected,
      mode: 'outlier' as const,
    },
  }
}

async function main() {
  console.log(`\n══ Trodo E2E validation ${RUN_ID} ══`)
  console.log(`Team ${config.teamId} | localMode=${config.localMode}`)
  console.log(`Patterns: ${DETECTOR_PATTERNS_FILTERED.length}\n`)

  if (!config.localMode) {
    console.warn('WARNING: VITE_LOCAL_MODE is not true — pipeline/firing steps will be skipped.')
  }

  const results: PatternResult[] = []

  for (const pattern of DETECTOR_PATTERNS_FILTERED) {
    console.log(`\n── ${pattern.category} / ${pattern.name} (${pattern.id}) ──`)
    const rec = recommendedSeedVolume(pattern.id)
    const entry: PatternResult = {
      id: pattern.id,
      name: pattern.name,
      category: pattern.category,
      categorySlug: patternCategorySlug(pattern.category),
      patternSlug: patternSlug(pattern.id),
      kind: pattern.kind,
      smoke: { status: 'pending', requestCount: 0 },
      volume: {
        ingested: 0,
        accepted: 0,
        rejected: 0,
        distinctUsers: rec.distinctUsers,
        occurrencesWritten: null,
        signaturesEvaluated: null,
        firingsCount: null,
        firedSignatures: [],
        evaluations: [],
      },
    }

    try {
      const smokeCtx = makeSeedContext(0, 0)
      const smoke = await ingestPatternOnce(pattern, smokeCtx)
      entry.smoke = { status: smoke.status, requestCount: smoke.requestCount }
      console.log(`  smoke: ${smoke.status} (${smoke.requestCount} HTTP call(s))`)

      const prep = await runWarmupIfNeeded(pattern)
      if (prep.warmup) {
        entry.warmup = prep.warmup
        console.log(
          `  warmup: ingested=${prep.warmup.ingested} accepted=${prep.warmup.accepted} rejected=${prep.warmup.rejected} mode=${prep.warmup.mode}`,
        )
      }
      if (prep.outlierInject) {
        entry.outlierInject = prep.outlierInject
        console.log(
          `  outlier inject: ingested=${prep.outlierInject.ingested} accepted=${prep.outlierInject.accepted} rejected=${prep.outlierInject.rejected} mode=${prep.outlierInject.mode}`,
        )
      }

      const seed = await seedBucketHot({
        pattern,
        distinctUsers: rec.distinctUsers,
        ingestsPerUser: rec.ingestsPerUser,
        delayMs: 40,
        onProgress: (p) => {
          if (p.ingested % 5 === 0 || p.phase === 'detecting' || p.phase === 'done') {
            process.stdout.write(`\r  volume: ${p.message}          `)
          }
        },
      })
      console.log('')

      entry.volume.ingested = seed.progress.ingested
      entry.volume.accepted = seed.progress.accepted
      entry.volume.rejected = seed.progress.rejected
      if (seed.pipeline) {
        entry.volume.occurrencesWritten = seed.pipeline.occurrencesWritten
        entry.volume.signaturesEvaluated = seed.pipeline.signaturesEvaluated
        entry.volume.firingsCount = seed.pipeline.firingsCount
        entry.volume.evaluations = seed.pipeline.evaluations.map((e) => ({
          signature_text: e.signature_text,
          fired: e.fired,
          reason: e.reason,
          occ_count: e.occ_count,
          user_count: e.user_count,
        }))
        entry.volume.firedSignatures = seed.pipeline.evaluations
          .filter((e) => e.fired)
          .map((e) => e.signature_text)
        console.log(
          `  pipeline: occ=${seed.pipeline.occurrencesWritten} eval=${seed.pipeline.signaturesEvaluated} firings=${seed.pipeline.firingsCount}`,
        )
        if (entry.volume.firedSignatures.length) {
          console.log(`  fired: ${entry.volume.firedSignatures.join(', ')}`)
        }
      } else {
        console.log('  pipeline: skipped (ingest-only or local mode off)')
      }
    } catch (err) {
      entry.error = err instanceof Error ? err.message : String(err)
      console.log(`  ERROR: ${entry.error}`)
    }

    results.push(entry)
  }

  const manifest = {
    runId: RUN_ID,
    teamId: config.teamId,
    account: config.account,
    distinctIdPrefixes: [config.bucketHotDistinctPrefix, 'tester-user-'],
    startedAt: RUN_ID,
    patternCount: results.length,
    results,
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2))
  console.log(`\nManifest written: ${MANIFEST_PATH}`)
  console.log('Run backend verifier:')
  console.log(`  node backend/scripts/verify-tester-e2e-manifest.js "${MANIFEST_PATH}"\n`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
