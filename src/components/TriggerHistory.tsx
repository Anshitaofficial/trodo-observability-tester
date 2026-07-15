import type { TriggerRecord } from '../types'

const TAG: Record<TriggerRecord['status'], string> = {
  accepted: 'tag-accepted',
  rejected: 'tag-rejected',
  failed: 'tag-failed',
  pending: 'tag-pending',
}

export function TriggerHistory({
  history,
  onToggleSignal,
  onToggleOccurrence,
  onClear,
}: {
  history: TriggerRecord[]
  onToggleSignal: (id: string) => void
  onToggleOccurrence: (id: string) => void
  onClear: () => void
}) {
  return (
    <div className="panel">
      <div className="panel-head">
        <span>Trigger history ({history.length})</span>
        <button className="tab" onClick={onClear} disabled={!history.length}>
          Clear
        </button>
      </div>
      <div className="panel-body">
        {history.length === 0 ? (
          <div className="empty">No triggers yet. Select a pattern and click Trigger.</div>
        ) : (
          <div className="code-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Pattern</th>
                  <th>Status</th>
                  <th>HTTP</th>
                  <th>Latency</th>
                  <th>Calls</th>
                  <th>Correlation key</th>
                  <th title="Tick once you confirm the signal in the Trodo dashboard">
                    Signal ✓
                  </th>
                  <th title="Tick once you confirm the signal_occurrence in the Trodo dashboard">
                    Occurrence ✓
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.ts.slice(11, 19)}</td>
                    <td>
                      {r.patternName}
                      <div className="mono" style={{ fontSize: 10 }}>
                        {r.category}
                      </div>
                    </td>
                    <td>
                      <span className={`status-tag ${TAG[r.status]}`}>{r.status}</span>
                    </td>
                    <td className="mono">{r.httpStatus ?? '—'}</td>
                    <td className="mono">{r.latencyMs != null ? `${r.latencyMs}ms` : '—'}</td>
                    <td className="mono">{r.requestCount}</td>
                    <td className="mono" title={`${r.correlationLabel}: ${r.correlationId}`}>
                      {r.correlationId.slice(0, 10)}…
                    </td>
                    <td>
                      <label className="verify-check">
                        <input
                          type="checkbox"
                          checked={r.signalDetected}
                          onChange={() => onToggleSignal(r.id)}
                        />
                      </label>
                    </td>
                    <td>
                      <label className="verify-check">
                        <input
                          type="checkbox"
                          checked={r.occurrenceDetected}
                          onChange={() => onToggleOccurrence(r.id)}
                        />
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
