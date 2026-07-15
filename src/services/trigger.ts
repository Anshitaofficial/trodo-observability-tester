// ---------------------------------------------------------------------------
// Orchestrates ONE trigger click. Branches on the scenario's `kind` since
// Trodo's real detectors don't all key off agent runs:
//
//   'agent-run'       — one run+spans POST (most detectors)
//   'agent-run-multi' — several sequential run+spans POSTs sharing one
//                       conversation_id (rephrase_loop's "turns")
//   'ux-event'        — a session-bootstrap POST, then one or more browser
//                       telemetry event POSTs (ux_rage family)
//
// Regardless of kind, one click still fires exactly one scenario — multi-step
// kinds just mean that scenario's realistic shape requires more than one
// HTTP call under the hood. There is no batching across scenarios.
// ---------------------------------------------------------------------------

import type {
  BuildContext,
  IngestResult,
  LogEntry,
  PatternScenario,
  TriggerRecord,
  TriggerStatus,
} from '../types'
import { config } from '../config'
import { buildRunIngest } from '../otel/runIngest'
import { shortId, uuid } from '../otel/ids'
import { makeLog } from './logger'
import { sendRun } from './ingest'
import { bootstrapUxSession, previewUxEventBody, sendUxEvent } from './uxIngest'
import { runLocalDetection } from './detectLocal'

export interface TriggerOutput {
  record: TriggerRecord
  logs: LogEntry[]
  requestPayload: unknown
  responsePayload: unknown
  ingest: IngestResult
  correlationId: string
  rootSpanId: string | null
}

function statusFromIngest(res: IngestResult): TriggerStatus {
  if (res.error || res.httpStatus === null) return 'failed'
  if (res.httpStatus >= 200 && res.httpStatus < 300 && res.success !== false)
    return 'accepted'
  return 'rejected'
}

function worstStatus(a: TriggerStatus, b: TriggerStatus): TriggerStatus {
  const rank: Record<TriggerStatus, number> = { accepted: 0, pending: 1, rejected: 2, failed: 3 }
  return rank[b] > rank[a] ? b : a
}

const CATEGORY_SLUG: Record<PatternScenario['category'], string> = {
  'Tool Failure': 'tool_failure',
  'Tool Misuse': 'tool_misuse',
  'Response Quality': 'response_quality',
  'UX Rage': 'ux_rage',
  'Generation Quality': 'generation_quality',
  'Custom Fixtures': 'generation_quality',
}

export function patternSlug(patternId: string): string {
  return patternId.replace(/-/g, '_')
}

async function maybeRunLocalDetection(
  pattern: PatternScenario,
  logs: LogEntry[],
  status: TriggerStatus,
): Promise<void> {
  if (!config.localMode || status !== 'accepted') return

  const embedWaitMs =
    pattern.category === 'Generation Quality' || pattern.category === 'Custom Fixtures'
      ? config.localEmbedWaitMs
      : 0

  await runLocalDetection(
    {
      teamId: config.teamId,
      category: CATEGORY_SLUG[pattern.category],
      pattern: pattern.category === 'Custom Fixtures' ? undefined : patternSlug(pattern.id),
      embedWaitMs,
    },
    logs,
  )
}

function newContext(overrides?: Partial<BuildContext>): BuildContext {
  const base = {
    teamId: config.teamId,
    account: config.account,
    distinctId: `tester-user-${shortId()}`,
    conversationId: `tester-session-${shortId()}`,
    firedAtIso: new Date().toISOString(),
  }
  return { ...base, ...overrides }
}

/** Build a deterministic seed context for bucket-hot volume tests. */
export function makeSeedContext(
  userIndex: number,
  batchIndex = 0,
  overrides?: Partial<BuildContext>,
): BuildContext {
  const stamp = Date.now()
  return newContext({
    distinctId: `${config.bucketHotDistinctPrefix}u${userIndex}-${stamp}`,
    conversationId: `tester-hot-conv-u${userIndex}-${batchIndex}-${stamp}`,
    firedAtIso: new Date().toISOString(),
    ...overrides,
  })
}

export function patternCategorySlug(category: PatternScenario['category']): string {
  return CATEGORY_SLUG[category]
}

/**
 * Ingest one pattern occurrence using a caller-supplied context (no local detection).
 * Used by bucket-hot volume seeding.
 */
export async function ingestPatternOnce(
  pattern: PatternScenario,
  ctx: BuildContext,
  logs: LogEntry[] = [],
): Promise<{ status: TriggerStatus; requestCount: number }> {
  if (pattern.kind === 'agent-run') {
    const trace = pattern.build(ctx)
    const { body } = buildRunIngest(trace, { baseUnixMs: Date.parse(ctx.firedAtIso) })
    const ingest = await sendRun({ body })
    return { status: statusFromIngest(ingest), requestCount: 1 }
  }

  if (pattern.kind === 'agent-run-multi') {
    const turns = pattern.buildTurns(ctx)
    let overallStatus: TriggerStatus = 'accepted'
    for (const trace of turns) {
      const { body } = buildRunIngest(trace, { baseUnixMs: Date.parse(ctx.firedAtIso) })
      // eslint-disable-next-line no-await-in-loop
      const ingest = await sendRun({ body })
      overallStatus = worstStatus(overallStatus, statusFromIngest(ingest))
    }
    return { status: overallStatus, requestCount: turns.length }
  }

  const sessionId = uuid()
  const bootstrap = await bootstrapUxSession({
    sessionId,
    userId: ctx.distinctId,
    distinctId: ctx.distinctId,
  })
  let overallStatus: TriggerStatus = statusFromIngest(bootstrap)
  const events = pattern.buildEvents(ctx)
  for (const event of events) {
    // eslint-disable-next-line no-await-in-loop
    const ingest = await sendUxEvent({ sessionId, userId: ctx.distinctId, event })
    overallStatus = worstStatus(overallStatus, statusFromIngest(ingest))
  }
  logs.push(
    makeLog(
      overallStatus === 'accepted' ? 'info' : 'error',
      `UX seed: session + ${events.length} event(s) for ${ctx.distinctId}`,
    ),
  )
  return { status: overallStatus, requestCount: 1 + events.length }
}

export async function triggerPattern(pattern: PatternScenario): Promise<TriggerOutput> {
  if (pattern.kind === 'agent-run') return triggerAgentRun(pattern)
  if (pattern.kind === 'agent-run-multi') return triggerAgentRunMulti(pattern)
  return triggerUxEvent(pattern)
}

// --------------------------- agent-run (single) ----------------------------

async function triggerAgentRun(
  pattern: Extract<PatternScenario, { kind: 'agent-run' }>,
): Promise<TriggerOutput> {
  const logs: LogEntry[] = []
  const firedAt = new Date()
  const ctx = newContext()
  ctx.firedAtIso = firedAt.toISOString()

  logs.push(
    makeLog('info', `Trigger fired: "${pattern.name}" (${pattern.category})`, {
      patternId: pattern.id,
      firedAt: ctx.firedAtIso,
      distinctId: ctx.distinctId,
      conversationId: ctx.conversationId,
    }),
  )

  const trace = pattern.build(ctx)
  logs.push(
    makeLog('info', `Built run with ${trace.spans.length} span(s)`, {
      agent: trace.metadata.agentName,
      spanKinds: trace.spans.map((s) => s.kind),
    }),
  )

  const { body, runId, rootSpanId } = buildRunIngest(trace, { baseUnixMs: firedAt.getTime() })
  logs.push(makeLog('info', 'Run assembled', { runId, rootSpanId, endpoint: config.documentedEndpoint }))

  let requestPayload: unknown = body
  const ingest = await sendRun({
    body,
    onRequest: (req) => {
      requestPayload = req.body
      logs.push(makeLog('request', `POST ${req.url}`, { method: req.method, headers: req.headers, body }))
    },
  })

  const status = statusFromIngest(ingest)
  let responsePayload: unknown = ingest.responseBody
  try {
    responsePayload = ingest.responseBody ? JSON.parse(ingest.responseBody) : {}
  } catch {
    /* keep raw text */
  }

  logSendResult(logs, ingest, status, pattern.verifyIn, pattern.expectedSignalOccurrence, runId)

  await maybeRunLocalDetection(pattern, logs, status)

  const record: TriggerRecord = {
    id: shortId(),
    ts: ctx.firedAtIso,
    patternId: pattern.id,
    patternName: pattern.name,
    category: pattern.category,
    scenarioKind: 'agent-run',
    status,
    httpStatus: ingest.httpStatus,
    latencyMs: ingest.latencyMs,
    correlationId: runId,
    correlationLabel: 'Run ID',
    rootSpanId,
    spansIngested: ingest.spansIngested,
    requestCount: 1,
    signalDetected: false,
    occurrenceDetected: false,
  }

  return { record, logs, requestPayload, responsePayload, ingest, correlationId: runId, rootSpanId }
}

// --------------------------- agent-run-multi (turns) ------------------------

async function triggerAgentRunMulti(
  pattern: Extract<PatternScenario, { kind: 'agent-run-multi' }>,
): Promise<TriggerOutput> {
  const logs: LogEntry[] = []
  const firedAt = new Date()
  const ctx = newContext()
  ctx.firedAtIso = firedAt.toISOString()

  logs.push(
    makeLog('info', `Trigger fired: "${pattern.name}" (${pattern.category}) — multi-turn`, {
      patternId: pattern.id,
      firedAt: ctx.firedAtIso,
      conversationId: ctx.conversationId,
    }),
  )

  const turns = pattern.buildTurns(ctx)
  logs.push(makeLog('info', `Built ${turns.length} sequential turn(s) sharing one conversation_id`))

  let totalLatency = 0
  let totalSpans = 0
  let lastRootSpanId: string | null = null
  let lastRequestPayload: unknown
  let lastResponsePayload: unknown
  let lastIngest: IngestResult | null = null
  let overallStatus: TriggerStatus = 'accepted'

  for (let i = 0; i < turns.length; i++) {
    const trace = turns[i]
    const { body, runId, rootSpanId } = buildRunIngest(trace, { baseUnixMs: firedAt.getTime() })
    logs.push(makeLog('info', `Turn ${i + 1}/${turns.length} assembled`, { runId, rootSpanId }))

    let requestPayload: unknown = body
    // eslint-disable-next-line no-await-in-loop
    const ingest = await sendRun({
      body,
      onRequest: (req) => {
        requestPayload = req.body
        logs.push(
          makeLog('request', `POST ${req.url} (turn ${i + 1}/${turns.length})`, {
            method: req.method,
            headers: req.headers,
            body,
          }),
        )
      },
    })

    const status = statusFromIngest(ingest)
    overallStatus = worstStatus(overallStatus, status)
    totalLatency += ingest.latencyMs
    totalSpans += ingest.spansIngested ?? 0
    lastRootSpanId = rootSpanId
    lastRequestPayload = requestPayload
    lastIngest = ingest

    let responsePayload: unknown = ingest.responseBody
    try {
      responsePayload = ingest.responseBody ? JSON.parse(ingest.responseBody) : {}
    } catch {
      /* keep raw text */
    }
    lastResponsePayload = responsePayload

    logs.push(
      makeLog(status === 'accepted' ? 'success' : 'error', `Turn ${i + 1}/${turns.length}: HTTP ${ingest.httpStatus} in ${ingest.latencyMs}ms`, {
        httpStatus: ingest.httpStatus,
        runId,
      }),
    )
  }

  logs.push(
    makeLog(
      overallStatus === 'accepted' ? 'info' : 'error',
      overallStatus === 'accepted'
        ? `All ${turns.length} turns accepted. Now verify the signal_occurrence in Trodo (conversation ${ctx.conversationId}).`
        : 'One or more turns were not accepted — signals will not be generated for this conversation.',
      { verifyIn: pattern.verifyIn, expectedOccurrence: pattern.expectedSignalOccurrence },
    ),
  )

  await maybeRunLocalDetection(pattern, logs, overallStatus)

  const record: TriggerRecord = {
    id: shortId(),
    ts: ctx.firedAtIso,
    patternId: pattern.id,
    patternName: pattern.name,
    category: pattern.category,
    scenarioKind: 'agent-run-multi',
    status: overallStatus,
    httpStatus: lastIngest?.httpStatus ?? null,
    latencyMs: totalLatency,
    correlationId: ctx.conversationId,
    correlationLabel: 'Conversation ID',
    rootSpanId: lastRootSpanId,
    spansIngested: totalSpans,
    requestCount: turns.length,
    signalDetected: false,
    occurrenceDetected: false,
  }

  return {
    record,
    logs,
    requestPayload: lastRequestPayload,
    responsePayload: lastResponsePayload,
    ingest: lastIngest as IngestResult,
    correlationId: ctx.conversationId,
    rootSpanId: lastRootSpanId,
  }
}

// --------------------------- ux-event (browser telemetry) -------------------

async function triggerUxEvent(
  pattern: Extract<PatternScenario, { kind: 'ux-event' }>,
): Promise<TriggerOutput> {
  const logs: LogEntry[] = []
  const ctx = newContext()
  const sessionId = uuid()

  logs.push(
    makeLog('info', `Trigger fired: "${pattern.name}" (${pattern.category}) — browser telemetry`, {
      patternId: pattern.id,
      firedAt: ctx.firedAtIso,
      sessionId,
    }),
  )

  logs.push(
    makeLog('request', `POST ${config.documentedUxSessionTrackEndpoint} (session bootstrap)`, {
      sessionId,
      userId: ctx.distinctId,
    }),
  )
  const bootstrap = await bootstrapUxSession({
    sessionId,
    userId: ctx.distinctId,
    distinctId: ctx.distinctId,
  })
  logs.push(
    makeLog(bootstrap.ok ? 'success' : 'error', `Session bootstrap: HTTP ${bootstrap.httpStatus} in ${bootstrap.latencyMs}ms`, {
      responseBody: bootstrap.responseBody,
    }),
  )

  const events = pattern.buildEvents(ctx)
  let totalLatency = bootstrap.latencyMs
  let overallStatus: TriggerStatus = statusFromIngest(bootstrap)
  let lastIngest: IngestResult = bootstrap
  let lastRequestPayload: unknown = null
  let lastResponsePayload: unknown = null

  for (let i = 0; i < events.length; i++) {
    const event = events[i]
    const requestPayload = previewUxEventBody({ sessionId, userId: ctx.distinctId, event })
    logs.push(
      makeLog('request', `POST ${config.documentedUxEventsEndpoint} (event ${i + 1}/${events.length}: ${event.eventName})`, {
        body: requestPayload,
      }),
    )
    // eslint-disable-next-line no-await-in-loop
    const ingest = await sendUxEvent({ sessionId, userId: ctx.distinctId, event })
    const status = statusFromIngest(ingest)
    overallStatus = worstStatus(overallStatus, status)
    totalLatency += ingest.latencyMs
    lastIngest = ingest
    lastRequestPayload = requestPayload
    try {
      lastResponsePayload = ingest.responseBody ? JSON.parse(ingest.responseBody) : {}
    } catch {
      lastResponsePayload = ingest.responseBody
    }
    logs.push(
      makeLog(status === 'accepted' ? 'success' : 'error', `Event ${i + 1}/${events.length} (${event.eventName}): HTTP ${ingest.httpStatus} in ${ingest.latencyMs}ms`, {
        responseBody: ingest.responseBody,
      }),
    )
  }

  logs.push(
    makeLog(
      overallStatus === 'accepted' ? 'info' : 'error',
      overallStatus === 'accepted'
        ? `Session + ${events.length} event(s) accepted. Now verify the signal_occurrence in Trodo (session ${sessionId}).`
        : 'Session bootstrap or an event was not accepted — signals will not be generated.',
      { verifyIn: pattern.verifyIn, expectedOccurrence: pattern.expectedSignalOccurrence },
    ),
  )

  await maybeRunLocalDetection(pattern, logs, overallStatus)

  const record: TriggerRecord = {
    id: shortId(),
    ts: ctx.firedAtIso,
    patternId: pattern.id,
    patternName: pattern.name,
    category: pattern.category,
    scenarioKind: 'ux-event',
    status: overallStatus,
    httpStatus: lastIngest.httpStatus,
    latencyMs: totalLatency,
    correlationId: sessionId,
    correlationLabel: 'Session ID',
    rootSpanId: null,
    spansIngested: null,
    requestCount: 1 + events.length,
    signalDetected: false,
    occurrenceDetected: false,
  }

  return {
    record,
    logs,
    requestPayload: lastRequestPayload,
    responsePayload: lastResponsePayload,
    ingest: lastIngest,
    correlationId: sessionId,
    rootSpanId: null,
  }
}

// --------------------------- shared logging helper --------------------------

function logSendResult(
  logs: LogEntry[],
  ingest: IngestResult,
  status: TriggerStatus,
  verifyIn: string,
  expectedOccurrence: string,
  runId: string,
): void {
  if (ingest.error) {
    logs.push(makeLog('error', `Ingestion request failed: ${ingest.error}`, { latencyMs: ingest.latencyMs }))
    return
  }
  logs.push(
    makeLog(
      status === 'accepted' ? 'success' : 'error',
      `HTTP ${ingest.httpStatus} in ${ingest.latencyMs}ms` +
        (ingest.spansIngested != null ? ` — ${ingest.spansIngested} span(s) ingested` : ''),
      {
        httpStatus: ingest.httpStatus,
        success: ingest.success,
        runIdReturned: ingest.runIdReturned,
        spansIngested: ingest.spansIngested,
        billedUnits: ingest.billedUnits,
        requestId: ingest.requestId,
        latencyMs: ingest.latencyMs,
      },
    ),
  )
  logs.push(
    makeLog(
      'info',
      status === 'accepted'
        ? `Accepted. Now verify the signal_occurrence in Trodo (run ${runId.slice(0, 8)}…).`
        : 'Not accepted — signals will not be generated for this trigger.',
      { verifyIn, expectedOccurrence },
    ),
  )
}
