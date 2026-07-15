/**
 * Bucket-hot volume seeding — fires many realistic ingests across distinct users
 * so signature volume crosses min_occurrences + min_distinct_users and the
 * bucket fires (signature_firings row).
 */
import type { LogEntry, PatternScenario } from '../types'
import { config } from '../config'
import { recommendedSeedVolume } from '../data/bucketHotThresholds'
import { makeLog } from './logger'
import {
  ingestPatternOnce,
  makeSeedContext,
  patternCategorySlug,
  patternSlug,
} from './trigger'
import { runLocalPipeline, type PipelineResult } from './pipelineLocal'

export type BucketHotPhase = 'idle' | 'ingesting' | 'detecting' | 'done' | 'error' | 'aborted'

export interface BucketHotSeedProgress {
  phase: BucketHotPhase
  ingested: number
  targetIngests: number
  usersDone: number
  targetUsers: number
  accepted: number
  rejected: number
  message: string
}

export interface BucketHotSeedOptions {
  pattern: PatternScenario
  distinctUsers?: number
  ingestsPerUser?: number
  /** Ms between ingest batches (0 = as fast as possible). */
  delayMs?: number
  onProgress?: (p: BucketHotSeedProgress) => void
  signal?: AbortSignal
}

export interface BucketHotSeedResult {
  progress: BucketHotSeedProgress
  pipeline: PipelineResult | null
  logs: LogEntry[]
}

function isGq(pattern: PatternScenario): boolean {
  return pattern.category === 'Generation Quality'
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (!ms) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

export async function seedBucketHot(options: BucketHotSeedOptions): Promise<BucketHotSeedResult> {
  const { pattern, signal } = options
  const logs: LogEntry[] = []
  const rec = recommendedSeedVolume(pattern.id)

  const targetUsers = options.distinctUsers ?? rec.distinctUsers
  const ingestsPerUser = options.ingestsPerUser ?? rec.ingestsPerUser
  const targetIngests = targetUsers * ingestsPerUser
  const delayMs = options.delayMs ?? 80

  let progress: BucketHotSeedProgress = {
    phase: 'ingesting',
    ingested: 0,
    targetIngests,
    usersDone: 0,
    targetUsers,
    accepted: 0,
    rejected: 0,
    message: `Seeding ${targetIngests} ingest(s) across ${targetUsers} user(s)…`,
  }
  options.onProgress?.(progress)

  logs.push(
    makeLog('info', `Bucket-hot seed start: ${pattern.name}`, {
      patternId: pattern.id,
      targetUsers,
      ingestsPerUser,
      threshold: rec.threshold,
    }),
  )

  try {
    for (let u = 0; u < targetUsers; u++) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')

      for (let i = 0; i < ingestsPerUser; i++) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')

        const ctx = makeSeedContext(u, i)
        // eslint-disable-next-line no-await-in-loop
        const { status } = await ingestPatternOnce(pattern, ctx, logs)

        progress = {
          ...progress,
          ingested: progress.ingested + 1,
          accepted: progress.accepted + (status === 'accepted' ? 1 : 0),
          rejected: progress.rejected + (status !== 'accepted' ? 1 : 0),
          message: `Ingest ${progress.ingested}/${targetIngests} (user ${u + 1}/${targetUsers})`,
        }
        options.onProgress?.(progress)

        if (delayMs > 0 && (progress.ingested < targetIngests)) {
          // eslint-disable-next-line no-await-in-loop
          await sleep(delayMs, signal)
        }
      }

      progress = {
        ...progress,
        usersDone: u + 1,
        message: `User ${u + 1}/${targetUsers} complete`,
      }
      options.onProgress?.(progress)
    }

    if (!config.localMode) {
      progress = {
        ...progress,
        phase: 'done',
        message:
          'Ingest complete. Enable VITE_LOCAL_MODE and run backend_app to execute detect → fire pipeline.',
      }
      options.onProgress?.(progress)
      logs.push(
        makeLog(
          'info',
          'Ingest-only mode — run detectors via cron or POST /api/issues/run-sync locally',
        ),
      )
      return { progress, pipeline: null, logs }
    }

    progress = {
      ...progress,
      phase: 'detecting',
      message: 'Running detect → evaluate → firings pipeline…',
    }
    options.onProgress?.(progress)

    const category = patternCategorySlug(pattern.category)
    const pat = patternSlug(pattern.id)
    const embedWaitMs = isGq(pattern) ? config.localEmbedWaitMs : 0

    const pipeline = await runLocalPipeline(
      {
        teamId: config.teamId,
        category,
        pattern: pat,
        embedWaitMs,
        distinctIdPrefix: config.bucketHotDistinctPrefix,
      },
      logs,
    )

    const fired = pipeline.evaluations.filter((e) => e.fired)
    progress = {
      ...progress,
      phase: pipeline.ok && fired.length > 0 ? 'done' : pipeline.ok ? 'done' : 'error',
      message: pipeline.ok
        ? fired.length > 0
          ? `Bucket hot — ${fired.length} signature(s) fired (${pipeline.firingsCount} firing row(s))`
          : `Pipeline ran but no signature fired yet (${pipeline.occurrencesWritten} occ written — check thresholds)`
        : `Pipeline failed: ${pipeline.error || `HTTP ${pipeline.httpStatus}`}`,
    }
    options.onProgress?.(progress)

    return { progress, pipeline, logs }
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError'
    progress = {
      ...progress,
      phase: aborted ? 'aborted' : 'error',
      message: aborted ? 'Seed aborted' : err instanceof Error ? err.message : String(err),
    }
    options.onProgress?.(progress)
    if (!aborted) {
      logs.push(makeLog('error', progress.message))
    }
    return { progress, pipeline: null, logs }
  }
}
