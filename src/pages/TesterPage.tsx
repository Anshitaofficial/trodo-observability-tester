import { useMemo, useState } from 'react'
import type { LogEntry, TriggerRecord } from '../types'
import { config } from '../config'
import { PATTERNS } from '../patterns'
import { triggerPattern } from '../services/trigger'
import { PatternSelector } from '../components/PatternSelector'
import { PatternDetails } from '../components/PatternDetails'
import { EventStatus, type TriggerOutputLike } from '../components/EventStatus'
import { PayloadViewer } from '../components/PayloadViewer'
import { LogsPanel } from '../components/LogsPanel'
import { TriggerHistory } from '../components/TriggerHistory'
import { BucketHotSeedPanel } from '../components/BucketHotSeedPanel'

type TesterMode = 'single' | 'bucket-hot'

const IDLE: TriggerOutputLike = {
  status: 'idle',
  httpStatus: null,
  latencyMs: null,
  correlationId: null,
  correlationLabel: 'Run ID',
  rootSpanId: null,
  spansIngested: null,
  requestCount: null,
}

export function TesterPage() {
  const [mode, setMode] = useState<TesterMode>('single')
  const [selectedId, setSelectedId] = useState(PATTERNS[0].id)
  const [busy, setBusy] = useState(false)
  const [event, setEvent] = useState<TriggerOutputLike>(IDLE)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [history, setHistory] = useState<TriggerRecord[]>([])
  const [request, setRequest] = useState<unknown>(undefined)
  const [response, setResponse] = useState<unknown>(undefined)

  const pattern = useMemo(
    () => PATTERNS.find((p) => p.id === selectedId) ?? PATTERNS[0],
    [selectedId],
  )

  async function handleTrigger() {
    if (busy) return
    setBusy(true)
    setEvent({ ...IDLE, status: 'pending' })
    setRequest(undefined)
    setResponse(undefined)

    const out = await triggerPattern(pattern)

    // Prepend this trigger's logs (newest run on top of the stream).
    setLogs((prev) => [...out.logs].reverse().concat(prev))
    setRequest(out.requestPayload)
    setResponse(out.responsePayload)
    setHistory((prev) => [out.record, ...prev])
    setEvent({
      status: out.record.status,
      httpStatus: out.record.httpStatus,
      latencyMs: out.record.latencyMs,
      correlationId: out.correlationId,
      correlationLabel: out.record.correlationLabel,
      rootSpanId: out.rootSpanId,
      spansIngested: out.record.spansIngested,
      requestCount: out.record.requestCount,
    })
    setBusy(false)
  }

  const toggle = (id: string, key: 'signalDetected' | 'occurrenceDetected') =>
    setHistory((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [key]: !r[key] } : r)),
    )

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-title">
          <div className="logo">T</div>
          <div>
            <h1>Trodo Observability Pattern Tester</h1>
            <div className="app-subtitle">
              {mode === 'single'
                ? `Manually trigger each of the ${PATTERNS.length} Trodo detectors, one at a time, and verify signal_occurrence.`
                : 'High-volume continuous seeding to cross bucket thresholds and trigger signature_firings.'}
            </div>
          </div>
        </div>
        <div className="workspace-chips">
          {config.localMode && (
            <span className="chip" style={{ background: '#1a4d2e', color: '#7dffb3' }}>
              Local mode
            </span>
          )}
          <span className="chip">
            Account <b>{config.account}</b>
          </span>
          <span className="chip">
            Team <b>{config.teamId}</b>
          </span>
          <span className="chip endpoint">{config.documentedEndpoint}</span>
        </div>
      </header>

      <div className="mode-tabs">
        <button
          type="button"
          className={`tab ${mode === 'single' ? 'active' : ''}`}
          onClick={() => setMode('single')}
        >
          Single trigger
        </button>
        <button
          type="button"
          className={`tab ${mode === 'bucket-hot' ? 'active' : ''}`}
          onClick={() => setMode('bucket-hot')}
        >
          Bucket hot seed
        </button>
      </div>

      {mode === 'bucket-hot' ? (
        <div className="grid bucket-hot-grid">
          <PatternSelector
            patterns={PATTERNS.filter((p) => p.category !== 'Custom Fixtures')}
            selectedId={selectedId}
            onSelect={setSelectedId}
            disabled={busy}
          />
          <BucketHotSeedPanel
            patterns={PATTERNS}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onLogs={(entries) => setLogs((prev) => [...entries].reverse().concat(prev))}
          />
          <div className="stack">
            <LogsPanel logs={logs} onClear={() => setLogs([])} />
          </div>
        </div>
      ) : (
        <>
      <div className="grid">
        <PatternSelector
          patterns={PATTERNS}
          selectedId={selectedId}
          onSelect={setSelectedId}
          disabled={busy}
        />

        <div className="stack">
          <EventStatus
            state={event}
            pattern={pattern}
            onTrigger={handleTrigger}
            disabled={busy}
          />
          <PatternDetails pattern={pattern} />
        </div>

        <div className="stack">
          <PayloadViewer request={request} response={response} />
          <LogsPanel logs={logs} onClear={() => setLogs([])} />
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <TriggerHistory
          history={history}
          onToggleSignal={(id) => toggle(id, 'signalDetected')}
          onToggleOccurrence={(id) => toggle(id, 'occurrenceDetected')}
          onClear={() => setHistory([])}
        />
      </div>
        </>
      )}
    </div>
  )
}
