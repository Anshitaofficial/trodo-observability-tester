// ---------------------------------------------------------------------------
// Shared domain types for the Trodo Observability Pattern Tester.
//
// The span/run models below mirror the EXACT JSON shape the official
// `trodo-node` SDK POSTs to `/api/sdk/runs/ingest` (verified against the
// published SDK source + a live 200 from the endpoint, AND against this
// repo's own backend detector source — see patterns/index.ts for the full
// docs-vs-code drift notes). Builders produce these; `runIngest.ts`
// serialises them to the `{ run, spans }` wire body.
//
// Three scenario KINDS exist because Trodo's real detectors don't all key off
// agent runs:
//   - 'agent-run'       — one run+spans POST (most detectors)
//   - 'agent-run-multi' — several sequential run+spans POSTs sharing one
//                         conversation_id (rephrase_loop needs >=3 "turns")
//   - 'ux-event'         — browser telemetry (ux_rage family): a session
//                         bootstrap POST, then one or more event POSTs —
//                         no agent run involved at all.
// ---------------------------------------------------------------------------

/** The 5 real Trodo detector categories (verified against production code,
 *  not just the public docs — see patterns/index.ts header). */
export type PatternCategory =
  | 'Tool Failure'
  | 'Tool Misuse'
  | 'Response Quality'
  | 'UX Rage'
  | 'Generation Quality'
  | 'Custom Fixtures'

/** Span kinds Trodo's run model recognises. `generic` = non-LLM/tool step. */
export type SpanKind = 'agent' | 'llm' | 'tool' | 'retrieval' | 'generic'

export type SpanStatus = 'ok' | 'error'

/**
 * A free-form attribute value. Primitives cover most cases, but some real
 * Trodo detectors (agent_loop, parallel_when_serial) read structured tool
 * call arguments/results out of `attributes.input` / `attributes.output` —
 * so nested JSON must be allowed here, not just scalars.
 */
export type AttrValue =
  | string
  | number
  | boolean
  | null
  | AttrValue[]
  | { [key: string]: AttrValue }

/**
 * A framework-neutral span model that maps 1:1 onto a Trodo `TrodoSpan`.
 * Builders fill the relevant subset; `runIngest.ts` emits the wire fields.
 */
export interface SpanModel {
  name: string
  kind: SpanKind
  /** Start time relative to the run's start, in milliseconds. */
  startOffsetMs: number
  /** Wall-clock duration in milliseconds. */
  durationMs: number
  status: SpanStatus
  /** Severity flag independent of ok/error (SDK `level`). */
  level?: 'error' | 'warning' | 'info'
  /**
   * For generation_quality v2 patterns, use structured span input
   * `{ system_instruction, context, query }` so per-field embeddings are populated.
   */
  input?: unknown
  output?: unknown

  // LLM fields
  model?: string
  provider?: string
  inputTokens?: number
  outputTokens?: number
  cost?: number
  temperature?: number

  // Tool fields
  toolName?: string

  // Error / HTTP fields (Tool-Failure detectors read status_code + error_type)
  errorType?: string
  errorMessage?: string
  /** HTTP / provider status code, as a string (SDK `status_code`). */
  statusCode?: string
  stackTrace?: string

  /** Free-form span attributes (SDK `attributes`). */
  attributes?: Record<string, AttrValue>

  /** Index (within the run's `spans` array) of the parent span. Omit = root. */
  parentIndex?: number
}

/** Workspace + user metadata attached to every run. */
export interface RunMetadata {
  siteId?: string
  teamId: string
  account: string
  distinctId: string
  conversationId: string
  agentName: string
  /** Free-form run metadata for filtering inside Trodo. */
  extra?: Record<string, AttrValue>
}

/**
 * A framework-neutral run (trace) model — the output of a pattern's payload
 * builder. `runIngest.ts` turns this into a `{ run, spans }` ingest body.
 */
export interface TraceModel {
  metadata: RunMetadata
  input: unknown
  output: unknown
  /** Ordered spans. The first root span (no parentIndex) is the run root. */
  spans: SpanModel[]
  /** Overall run status. Defaults to 'ok' (agent handled the failure). */
  status?: SpanStatus
  errorSummary?: string
  errorType?: string
  /**
   * Wall-clock offset (ms) this run's turn starts at, relative to the
   * trigger's fired-at time. Used by 'agent-run-multi' scenarios so
   * sequential turns land at distinct, increasing `started_at` timestamps
   * (rephrase_loop orders turns by `started_at`).
   */
  turnOffsetMs?: number
}

// --------------------------- UX event (browser telemetry) -----------------

/** Event names the ux_rage detectors' source tables recognise. */
export type UxEventName =
  | 'rage_click'
  | 'dead_click'
  | 'exit_intent'
  | 'form_abandoned'
  | 'page_performance'

/**
 * One browser telemetry event, in the exact `auto_event_data` shape the real
 * `trodo-client-sdk` sends (pre-transform SDK field names — e.g. `time_span`
 * not `time_span_ms`, `scroll_depth` not `scroll_depth_at_exit`, `status` not
 * `status_code`, `lcp` not `lcp_ms`. Getting this wrong means the row lands
 * with NULLs in the columns the detectors filter on and silently never
 * qualifies).
 */
export interface UxEventModel {
  eventName: UxEventName
  eventCategory: string
  /** Event-specific fields exactly matching the SDK's field names. */
  autoEventData: Record<string, AttrValue>
  pageData: {
    currentUrl: string
    pageTitle: string
    uri: string
    referrer?: string | null
    screenHeight: number
    screenWidth: number
    viewportHeight: number
    viewportWidth: number
    dpi: number
  }
}

/** Static, human-readable metadata shared by every scenario kind. */
interface ScenarioBase {
  /** Stable slug, e.g. "hard-failure". */
  id: string
  /** Exact detector name, e.g. "Hard failure". */
  name: string
  category: PatternCategory
  /** What the detector looks for (verified against detector source). */
  description: string
  /** The realistic scenario this tester reproduces. */
  scenario: string
  /** What Trodo should do with the ingested data. */
  expectedBehavior: string
  /** The signal (issue) Trodo should raise. */
  expectedSignal: string
  /** The single signal_occurrence this one trigger should create. */
  expectedSignalOccurrence: string
  /** Where/how to verify inside the Trodo dashboard. */
  verifyIn: string
  /** Dashboard fields that should match the ingested data. */
  dashboardFields: string[]
}

/** Most detectors: one run+spans POST. */
export interface AgentRunScenario extends ScenarioBase {
  kind: 'agent-run'
  build: (ctx: BuildContext) => TraceModel
}

/**
 * rephrase_loop only: several sequential run+spans POSTs sharing one
 * conversation_id, ordered by started_at, simulating a real back-and-forth
 * conversation. Each array element is sent as its own ingest call.
 */
export interface AgentRunMultiScenario extends ScenarioBase {
  kind: 'agent-run-multi'
  buildTurns: (ctx: BuildContext) => TraceModel[]
}

/**
 * ux_rage only: browser telemetry, not an agent run at all. A session must
 * be bootstrapped first (POST /api/sdk/track), then each event POSTed
 * (POST /api/events) against that session_id.
 */
export interface UxEventScenario extends ScenarioBase {
  kind: 'ux-event'
  buildEvents: (ctx: BuildContext) => UxEventModel[]
}

export type PatternScenario =
  | AgentRunScenario
  | AgentRunMultiScenario
  | UxEventScenario

/** Per-trigger context passed into a builder. */
export interface BuildContext {
  teamId: string
  account: string
  /** Stable-ish synthetic end user for this trigger. */
  distinctId: string
  /** Conversation/session id for this trigger. */
  conversationId: string
  /** ISO timestamp the trigger fired. */
  firedAtIso: string
  /**
   * Optional deterministic fixture control used by E2E warm-up runs.
   * When omitted, patterns default to their normal random behavior.
   */
  syntheticMode?: 'random' | 'baseline' | 'outlier'
}

// --------------------------- Logging / history ----------------------------

export type LogLevel = 'info' | 'request' | 'response' | 'success' | 'error'

export interface LogEntry {
  id: string
  ts: string
  level: LogLevel
  message: string
  /** Optional structured detail rendered as JSON. */
  detail?: unknown
}

export type TriggerStatus = 'pending' | 'accepted' | 'rejected' | 'failed'

/** One row in the trigger history table. */
export interface TriggerRecord {
  id: string
  ts: string
  patternId: string
  patternName: string
  category: PatternCategory
  scenarioKind: PatternScenario['kind']
  status: TriggerStatus
  /** Representative HTTP status (last call, or the first non-2xx). */
  httpStatus: number | null
  /** Total latency across every HTTP call this trigger made. */
  latencyMs: number | null
  /** run_id / conversation_id (agent-run/-multi) or session_id (ux-event). */
  correlationId: string
  correlationLabel: 'Run ID' | 'Conversation ID' | 'Session ID'
  rootSpanId: string | null
  spansIngested: number | null
  /** How many HTTP calls this one trigger made (turns, or session+events). */
  requestCount: number
  /**
   * signal_occurrences are generated ASYNCHRONOUSLY by Trodo's detectors and
   * are NOT returned by the ingest endpoint. These flags are ticked by the user
   * after they confirm detection in the dashboard (manual verification).
   */
  signalDetected: boolean
  occurrenceDetected: boolean
}

/** Result of one HTTP call to an ingestion endpoint (run or ux event). */
export interface IngestResult {
  ok: boolean
  httpStatus: number | null
  latencyMs: number
  requestId: string | null
  responseBody: string
  responseHeaders: Record<string, string>
  /** Parsed from the response when present (agent-run ingest only). */
  success: boolean | null
  runIdReturned: string | null
  spansIngested: number | null
  billedUnits: number | null
  error?: string
}
