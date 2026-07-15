import type { PatternScenario } from '../types'

export interface TriggerOutputLike {
  status: 'idle' | 'pending' | 'accepted' | 'rejected' | 'failed'
  httpStatus: number | null
  latencyMs: number | null
  correlationId: string | null
  correlationLabel: 'Run ID' | 'Conversation ID' | 'Session ID'
  rootSpanId: string | null
  spansIngested: number | null
  requestCount: number | null
}

const LABELS: Record<TriggerOutputLike['status'], string> = {
  idle: 'Idle — no event sent yet',
  pending: 'Sending event…',
  accepted: 'Accepted by Trodo',
  rejected: 'Rejected by Trodo',
  failed: 'Request failed',
}

export function EventStatus({
  state,
  pattern,
  onTrigger,
  disabled,
}: {
  state: TriggerOutputLike
  pattern: PatternScenario
  onTrigger: () => void
  disabled: boolean
}) {
  const hint =
    pattern.kind === 'agent-run-multi'
      ? 'Fires one scenario as several sequential runs sharing one conversation_id (this pattern structurally needs multiple turns).'
      : pattern.kind === 'ux-event'
        ? 'Fires one scenario as a session bootstrap + browser telemetry event(s) — no agent run involved.'
        : 'Fires exactly one production-like run for this pattern.'

  return (
    <div className="panel">
      <div className="panel-head">Trigger &amp; event status</div>
      <div className="panel-body">
        <div className="trigger-row">
          <button className="btn-trigger" onClick={onTrigger} disabled={disabled}>
            {state.status === 'pending' ? '● Sending…' : '▶ Trigger'} {pattern.name}
          </button>
          <span className={`status-pill status-${state.status}`}>
            <span className="sd" />
            {LABELS[state.status]}
          </span>
        </div>
        <p className="hint">
          {hint} One trigger = one <code>signal_occurrence</code> (or, for multi-turn/multi-event
          scenarios, one coherent group of them).
        </p>

        <div className="stat-grid">
          <div className="stat">
            <div className="k">HTTP status</div>
            <div className="v">{state.httpStatus ?? '—'}</div>
          </div>
          <div className="stat">
            <div className="k">Latency</div>
            <div className="v">{state.latencyMs != null ? `${state.latencyMs} ms` : '—'}</div>
          </div>
          <div className="stat">
            <div className="k">HTTP calls made</div>
            <div className="v">{state.requestCount ?? '—'}</div>
          </div>
          <div className="stat">
            <div className="k">Spans ingested</div>
            <div className="v">{state.spansIngested ?? '—'}</div>
          </div>
          <div className="stat">
            <div className="k">{state.correlationLabel} (verify key)</div>
            <div className="v">{state.correlationId ?? '—'}</div>
          </div>
          <div className="stat">
            <div className="k">Root span ID</div>
            <div className="v">{state.rootSpanId ?? '—'}</div>
          </div>
          <div className="stat">
            <div className="k">Signal ID</div>
            <div className="v" title="Signals / signal_occurrences are generated asynchronously by Trodo's detectors and viewed in the dashboard, not returned by the ingest endpoint.">
              async ⟶ dashboard
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
