// createTrace() — assembles a complete run (TraceModel) from metadata + spans.
// The first span in `spans` MUST be the execution root (from createExecution).

import type { RunMetadata, SpanModel, TraceModel } from '../../types'

export function createTrace(params: {
  metadata: RunMetadata
  input: unknown
  output: unknown
  spans: SpanModel[]
  /** 'agent-run-multi' scenarios only — stagger this turn's started_at. */
  turnOffsetMs?: number
}): TraceModel {
  return {
    metadata: params.metadata,
    input: params.input,
    output: params.output,
    spans: params.spans,
    turnOffsetMs: params.turnOffsetMs,
  }
}
