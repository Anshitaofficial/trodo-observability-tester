import type { LogEntry } from '../types'

function time(ts: string): string {
  return ts.slice(11, 23) // HH:MM:SS.mmm
}

export function LogsPanel({ logs, onClear }: { logs: LogEntry[]; onClear: () => void }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <span>Logs</span>
        <button className="tab" onClick={onClear} disabled={!logs.length}>
          Clear
        </button>
      </div>
      <div className="panel-body">
        {logs.length === 0 ? (
          <div className="empty">Detailed logs appear here on every trigger.</div>
        ) : (
          <div className="logs">
            {logs.map((log) => (
              <div className="log" key={log.id}>
                <span className="t">{time(log.ts)}</span>
                <span className={`lv ${log.level}`}>{log.level}</span>
                <span className="msg">
                  {log.message}
                  {log.detail !== undefined && (
                    <details>
                      <summary>detail</summary>
                      <pre className="detail">
                        {typeof log.detail === 'string'
                          ? log.detail
                          : JSON.stringify(log.detail, null, 2)}
                      </pre>
                    </details>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
