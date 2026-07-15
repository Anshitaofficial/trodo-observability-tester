// ---------------------------------------------------------------------------
// Converts a framework-neutral TraceModel into the native Trodo run-ingest body
// (`{ run, spans }`) that the official trodo-node SDK POSTs to
// `/api/sdk/runs/ingest`. Building the payload by hand (rather than pulling the
// SDK) gives the tester full, auditable control over exactly what each span
// carries — which is the whole point of a detector tester.
//
// Schema source: trodo-node dist (TrodoSpanProcessor.ingestRun / wrapAgent),
// confirmed by a live 200 { success, run_id, spans_ingested } from the endpoint.
// ---------------------------------------------------------------------------

import type { SpanModel, TraceModel } from '../types'
import { uuid } from './ids'

export interface RunIngestResult {
  /** The `{ run, spans }` body sent to /api/sdk/runs/ingest. */
  body: unknown
  runId: string
  rootSpanId: string
  spanIds: string[]
}

export interface RunIngestOptions {
  /** Wall-clock ms the run started (usually Date.now() at trigger time). */
  baseUnixMs: number
}

function iso(ms: number): string {
  return new Date(ms).toISOString()
}

// The backend's span/run input+output JSONB columns accept objects, strings and
// scalars, but reject a TOP-LEVEL JSON array ("invalid input syntax for type
// json"). Chat-message prompts and retrieval-document lists are arrays, so wrap
// any top-level array in an object. Nested arrays (e.g. { tool_calls: [...] })
// are fine and pass through untouched.
function jsonSafe(v: unknown): unknown {
  return Array.isArray(v) ? { value: v } : v
}

/** Drop undefined values so the JSON body stays clean. */
function compact<T extends Record<string, unknown>>(obj: T): T {
  const out = {} as T
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) (out as Record<string, unknown>)[k] = v
  }
  return out
}

function aggregate(spans: SpanModel[]) {
  let tokensIn = 0
  let tokensOut = 0
  let toolCount = 0
  let errorCount = 0
  for (const s of spans) {
    if (s.inputTokens) tokensIn += s.inputTokens
    if (s.outputTokens) tokensOut += s.outputTokens
    if (s.kind === 'tool') toolCount += 1
    if (s.status === 'error') errorCount += 1
  }
  return {
    total_tokens_in: tokensIn,
    total_tokens_out: tokensOut,
    total_cost: 0,
    span_count: spans.length,
    tool_count: toolCount,
    error_count: errorCount,
  }
}

export function buildRunIngest(
  trace: TraceModel,
  opts: RunIngestOptions,
): RunIngestResult {
  // 'agent-run-multi' scenarios (rephrase_loop) stagger sequential turns via
  // turnOffsetMs so each turn lands at a distinct, increasing started_at.
  const baseUnixMs = opts.baseUnixMs + (trace.turnOffsetMs ?? 0)
  const runId = uuid()
  const spanIds = trace.spans.map(() => uuid())
  const rootIndex = trace.spans.findIndex((s) => s.parentIndex === undefined)
  const rootSpanId = rootIndex >= 0 ? spanIds[rootIndex] : spanIds[0]

  const spans = trace.spans.map((span, i) => {
    const start = baseUnixMs + span.startOffsetMs
    const end = start + span.durationMs
    return compact({
      span_id: spanIds[i],
      run_id: runId,
      parent_span_id:
        span.parentIndex !== undefined ? spanIds[span.parentIndex] : null,
      kind: span.kind,
      name: span.name,
      status: span.status,
      level: span.level,
      started_at: iso(start),
      ended_at: iso(end),
      duration_ms: span.durationMs,
      input: jsonSafe(span.input),
      output: jsonSafe(span.output),
      model: span.model,
      provider: span.provider,
      input_tokens: span.inputTokens,
      output_tokens: span.outputTokens,
      cost: span.cost,
      temperature: span.temperature,
      tool_name: span.toolName,
      error_type: span.errorType,
      error_message: span.errorMessage,
      status_code: span.statusCode,
      stack_trace: span.stackTrace,
      attributes: span.attributes,
    })
  })

  const m = trace.metadata
  const agg = aggregate(trace.spans)
  const runStart = baseUnixMs
  const runEnd =
    baseUnixMs + Math.max(...trace.spans.map((s) => s.startOffsetMs + s.durationMs), 0)

  const metadata: Record<string, unknown> = {
    team_id: m.teamId,
    account: m.account,
    ...m.extra,
  }

  const run = compact({
    run_id: runId,
    agent_name: m.agentName,
    distinct_id: m.distinctId,
    conversation_id: m.conversationId ?? null,
    parent_run_id: null,
    status: trace.status ?? 'ok',
    level: trace.status === 'error' ? 'error' : undefined,
    input: jsonSafe(trace.input),
    output: jsonSafe(trace.output),
    started_at: iso(runStart),
    ended_at: iso(runEnd),
    duration_ms: runEnd - runStart,
    error_summary: trace.errorSummary,
    error_type: trace.errorType,
    metadata,
    ...agg,
  })

  return { body: { run, spans }, runId, rootSpanId, spanIds }
}
