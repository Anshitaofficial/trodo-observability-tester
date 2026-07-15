// ---------------------------------------------------------------------------
// Registry of Trodo detectors, grouped by REAL production category.
// Current REAL, live category breakdown — **28 total**:
//   Tool Failure       (7)
//   Tool Misuse        (3)
//   Response Quality   (2)
//   UX Rage            (6)
//   Generation Quality (7) — alignment v2 unified scorer
//   Custom Fixtures    (7) — production chat-analyst snapshots
// ---------------------------------------------------------------------------

import type { PatternCategory, PatternScenario } from '../types'

// Tool Failure (7)
import { hardFailure } from './toolFailure/hardFailure'
import { validationFailure } from './toolFailure/validationFailure'
import { rateLimitStorm } from './toolFailure/rateLimitStorm'
import { authFailure } from './toolFailure/authFailure'
import { latencyOutlier } from './toolFailure/latencyOutlier'
import { silentEmpty } from './toolFailure/silentEmpty'
import { retryExhaustion } from './toolFailure/retryExhaustion'

// Tool Misuse (3)
import { agentLoop } from './toolMisuse/agentLoop'
import { parallelWhenSerial } from './toolMisuse/parallelWhenSerial'
import { toolCallStorm } from './toolMisuse/toolCallStorm'

// Response Quality (2)
import { languageMismatch } from './responseQuality/languageMismatch'
import { rephraseLoop } from './responseQuality/rephraseLoop'

// UX Rage (6)
import { rageClickHot } from './uxRage/rageClickHot'
import { deadZone } from './uxRage/deadZone'
import { formAbandon } from './uxRage/formAbandon'
import { exitIntentBurst } from './uxRage/exitIntentBurst'
import { scrollDeadEnd } from './uxRage/scrollDeadEnd'
import { slowLcp } from './uxRage/slowLcp'

// Generation Quality (7) — v2 alignment patterns
import { contextualGrounding } from './generationQuality/contextualGrounding'
import { ruleAdherence } from './generationQuality/ruleAdherence'
import { logicalContradiction } from './generationQuality/logicalContradiction'
import { trajectoryConfabulation } from './generationQuality/trajectoryConfabulation'
import { factualRetention } from './generationQuality/factualRetention'
import { semanticEcho } from './generationQuality/semanticEcho'
import { refusalOverreach } from './generationQuality/refusalOverreach'

// Custom Fixtures (7) — production chat-analyst LLM snapshots
import {
  rageClicksTopUrls,
  errorRunsFinal,
  networkErrorCount,
  frustratedRunsPlan,
  frustratedRunsAggregate,
  frustratedRunsFinal,
  retentionPlanArrayContext,
} from './customFixtures'

export const PATTERNS: PatternScenario[] = [
  // Tool Failure
  hardFailure,
  validationFailure,
  rateLimitStorm,
  authFailure,
  latencyOutlier,
  silentEmpty,
  retryExhaustion,
  // Tool Misuse
  agentLoop,
  parallelWhenSerial,
  toolCallStorm,
  // Response Quality
  languageMismatch,
  rephraseLoop,
  // UX Rage
  rageClickHot,
  deadZone,
  formAbandon,
  exitIntentBurst,
  scrollDeadEnd,
  slowLcp,
  // Generation Quality (v2)
  contextualGrounding,
  ruleAdherence,
  logicalContradiction,
  trajectoryConfabulation,
  factualRetention,
  semanticEcho,
  refusalOverreach,
  // Custom Fixtures
  rageClicksTopUrls,
  errorRunsFinal,
  networkErrorCount,
  frustratedRunsPlan,
  frustratedRunsAggregate,
  frustratedRunsFinal,
  retentionPlanArrayContext,
]

export const CATEGORIES: PatternCategory[] = [
  'Tool Failure',
  'Tool Misuse',
  'Response Quality',
  'UX Rage',
  'Generation Quality',
  'Custom Fixtures',
]

export function patternsByCategory(
  category: PatternCategory,
): PatternScenario[] {
  return PATTERNS.filter((p) => p.category === category)
}

export function getPattern(id: string): PatternScenario | undefined {
  return PATTERNS.find((p) => p.id === id)
}

const EXPECTED_PATTERN_COUNT = 32
if (PATTERNS.length !== EXPECTED_PATTERN_COUNT) {
  // eslint-disable-next-line no-console
  console.warn(
    `[trodo-tester] expected ${EXPECTED_PATTERN_COUNT} patterns, found ${PATTERNS.length}`,
  )
}
