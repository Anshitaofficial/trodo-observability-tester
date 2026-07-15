import { useState } from 'react'

function stringify(v: unknown): string {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v, null, 2)
  } catch {
    return String(v)
  }
}

/**
 * Renders the request and response payloads side-by-side in tabs so they can be
 * inspected exactly as sent/received.
 */
export function PayloadViewer({
  request,
  response,
}: {
  request: unknown
  response: unknown
}) {
  const [tab, setTab] = useState<'request' | 'response'>('request')
  const content = tab === 'request' ? request : response
  const text = stringify(content)

  const copy = () => {
    void navigator.clipboard?.writeText(text)
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <span>Payloads</span>
        <div className="tabs">
          <button
            className={`tab ${tab === 'request' ? 'active' : ''}`}
            onClick={() => setTab('request')}
          >
            Request
          </button>
          <button
            className={`tab ${tab === 'response' ? 'active' : ''}`}
            onClick={() => setTab('response')}
          >
            Response
          </button>
          <button className="tab" onClick={copy} title="Copy to clipboard">
            ⧉ Copy
          </button>
        </div>
      </div>
      <div className="panel-body">
        {content === undefined || content === null ? (
          <div className="empty">
            No {tab} payload yet — trigger a pattern to populate this.
          </div>
        ) : (
          <pre className="code">{text}</pre>
        )}
      </div>
    </div>
  )
}
