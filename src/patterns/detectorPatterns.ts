/**
 * Detector patterns only (excludes Custom Fixtures which import .txt assets).
 * Use in Node CLI scripts — avoid importing ../patterns/index.ts under tsx.
 */
import type { PatternScenario } from '../types'

import { hardFailure } from './toolFailure/hardFailure'
import { validationFailure } from './toolFailure/validationFailure'
import { rateLimitStorm } from './toolFailure/rateLimitStorm'
import { authFailure } from './toolFailure/authFailure'
import { latencyOutlier } from './toolFailure/latencyOutlier'
import { silentEmpty } from './toolFailure/silentEmpty'
import { retryExhaustion } from './toolFailure/retryExhaustion'

import { agentLoop } from './toolMisuse/agentLoop'
import { parallelWhenSerial } from './toolMisuse/parallelWhenSerial'
import { toolCallStorm } from './toolMisuse/toolCallStorm'

import { languageMismatch } from './responseQuality/languageMismatch'
import { rephraseLoop } from './responseQuality/rephraseLoop'

import { rageClickHot } from './uxRage/rageClickHot'
import { deadZone } from './uxRage/deadZone'
import { formAbandon } from './uxRage/formAbandon'
import { exitIntentBurst } from './uxRage/exitIntentBurst'
import { scrollDeadEnd } from './uxRage/scrollDeadEnd'
import { slowLcp } from './uxRage/slowLcp'

import { contextualGrounding } from './generationQuality/contextualGrounding'
import { ruleAdherence } from './generationQuality/ruleAdherence'
import { logicalContradiction } from './generationQuality/logicalContradiction'
import { trajectoryConfabulation } from './generationQuality/trajectoryConfabulation'
import { factualRetention } from './generationQuality/factualRetention'
import { semanticEcho } from './generationQuality/semanticEcho'
import { refusalOverreach } from './generationQuality/refusalOverreach'

export const DETECTOR_PATTERNS: PatternScenario[] = [
  hardFailure,
  validationFailure,
  rateLimitStorm,
  authFailure,
  latencyOutlier,
  silentEmpty,
  retryExhaustion,
  agentLoop,
  parallelWhenSerial,
  toolCallStorm,
  languageMismatch,
  rephraseLoop,
  rageClickHot,
  deadZone,
  formAbandon,
  exitIntentBurst,
  scrollDeadEnd,
  slowLcp,
  contextualGrounding,
  ruleAdherence,
  logicalContradiction,
  trajectoryConfabulation,
  factualRetention,
  semanticEcho,
  refusalOverreach,
]
