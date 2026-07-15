/**
 * Default firing thresholds per pattern (registry seed values).
 * Used to compute recommended seed volume for bucket-hot testing.
 *
 * Runtime thresholds may differ per team (pattern_thresholds table) — the UI
 * shows these defaults; local mode can override via the Issues Thresholds panel.
 */
export interface BucketHotThreshold {
  minOccurrences: number
  minUsers: number
  lookbackMs: number
  /** Extra occurrences above min to ensure the bucket clears the bar. */
  seedBuffer: number
}

const DEFAULT: BucketHotThreshold = {
  minOccurrences: 3,
  minUsers: 2,
  lookbackMs: 86_400_000,
  seedBuffer: 2,
}

/** pattern id (slug) → threshold profile */
export const BUCKET_HOT_THRESHOLDS: Record<string, BucketHotThreshold> = {
  // tool_failure
  'hard-failure': { ...DEFAULT, minUsers: 1 },
  'validation-failure': { ...DEFAULT, minUsers: 1 },
  'rate-limit-storm': { minOccurrences: 10, minUsers: 1, lookbackMs: 86_400_000, seedBuffer: 3 },
  'auth-failure': { ...DEFAULT, minUsers: 1 },
  'latency-outlier': { ...DEFAULT, minUsers: 1 },
  'silent-empty': { ...DEFAULT, minUsers: 1 },
  'retry-exhaustion': { ...DEFAULT, minUsers: 1 },
  // tool_misuse
  'agent-loop': { ...DEFAULT, minUsers: 1 },
  'parallel-when-serial': { ...DEFAULT, minUsers: 1 },
  'tool-call-storm': { ...DEFAULT, minUsers: 1 },
  // response_quality
  'rephrase-loop': DEFAULT,
  'language-mismatch': DEFAULT,
  // ux_rage
  'rage-click-hot': { minOccurrences: 5, minUsers: 3, lookbackMs: 900_000, seedBuffer: 2 },
  'dead-zone': { minOccurrences: 5, minUsers: 1, lookbackMs: 86_400_000, seedBuffer: 2 },
  'form-abandon': { minOccurrences: 5, minUsers: 1, lookbackMs: 86_400_000, seedBuffer: 2 },
  'exit-intent-burst': { minOccurrences: 10, minUsers: 1, lookbackMs: 86_400_000, seedBuffer: 3 },
  'scroll-dead-end': { minOccurrences: 5, minUsers: 1, lookbackMs: 86_400_000, seedBuffer: 2 },
  'slow-lcp': { minOccurrences: 5, minUsers: 1, lookbackMs: 86_400_000, seedBuffer: 2 },
  // generation_quality v2 (all 7)
  'contextual-grounding': DEFAULT,
  'rule-adherence': DEFAULT,
  'logical-contradiction': DEFAULT,
  'trajectory-confabulation': DEFAULT,
  'factual-retention': DEFAULT,
  'semantic-echo': DEFAULT,
  'refusal-overreach': DEFAULT,
}

export function getBucketHotThreshold(patternId: string): BucketHotThreshold {
  return BUCKET_HOT_THRESHOLDS[patternId] ?? DEFAULT
}

/** Recommended total ingests + distinct users to clear the firing bar with headroom. */
export function recommendedSeedVolume(patternId: string): {
  totalIngests: number
  distinctUsers: number
  ingestsPerUser: number
  threshold: BucketHotThreshold
} {
  const threshold = getBucketHotThreshold(patternId)
  const totalIngests = threshold.minOccurrences + threshold.seedBuffer
  const distinctUsers = threshold.minUsers + (threshold.minUsers > 1 ? 1 : 0)
  const ingestsPerUser = Math.max(1, Math.ceil(totalIngests / distinctUsers))
  return {
    totalIngests: distinctUsers * ingestsPerUser,
    distinctUsers,
    ingestsPerUser,
    threshold,
  }
}

export function formatLookback(ms: number): string {
  if (ms >= 86_400_000) return `${Math.round(ms / 86_400_000)}d`
  if (ms >= 3_600_000) return `${Math.round(ms / 3_600_000)}h`
  if (ms >= 60_000) return `${Math.round(ms / 60_000)}m`
  return `${Math.round(ms / 1000)}s`
}
