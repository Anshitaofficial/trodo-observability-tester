import { useMemo, useRef, useState } from 'react'
import type { LogEntry, PatternScenario } from '../types'
import { config } from '../config'
import {
  formatLookback,
  getBucketHotThreshold,
  recommendedSeedVolume,
} from '../data/bucketHotThresholds'
import { seedBucketHot, type BucketHotSeedProgress } from '../services/bucketHotSeed'
import type { PipelineFiring, PipelineEvalResult } from '../services/pipelineLocal'

const IDLE_PROGRESS: BucketHotSeedProgress = {
  phase: 'idle',
  ingested: 0,
  targetIngests: 0,
  usersDone: 0,
  targetUsers: 0,
  accepted: 0,
  rejected: 0,
  message: 'Configure volume and start seeding.',
}

interface Props {
  patterns: PatternScenario[]
  selectedId: string
  onSelect: (id: string) => void
  onLogs: (entries: LogEntry[]) => void
}

export function BucketHotSeedPanel({ patterns, selectedId, onSelect, onLogs }: Props) {
  const seedable = useMemo(
    () => patterns.filter((p) => p.category !== 'Custom Fixtures'),
    [patterns],
  )
  const pattern = useMemo(
    () => seedable.find((p) => p.id === selectedId) ?? seedable[0],
    [seedable, selectedId],
  )

  const rec = useMemo(() => recommendedSeedVolume(pattern.id), [pattern.id])
  const threshold = useMemo(() => getBucketHotThreshold(pattern.id), [pattern.id])

  const [distinctUsers, setDistinctUsers] = useState(rec.distinctUsers)
  const [ingestsPerUser, setIngestsPerUser] = useState(rec.ingestsPerUser)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<BucketHotSeedProgress>(IDLE_PROGRESS)
  const [evaluations, setEvaluations] = useState<PipelineEvalResult[]>([])
  const [firings, setFirings] = useState<PipelineFiring[]>([])
  const abortRef = useRef<AbortController | null>(null)

  const totalIngests = distinctUsers * ingestsPerUser
  const pct =
    progress.targetIngests > 0
      ? Math.min(100, Math.round((progress.ingested / progress.targetIngests) * 100))
      : 0

  function resetVolume() {
    setDistinctUsers(rec.distinctUsers)
    setIngestsPerUser(rec.ingestsPerUser)
  }

  async function handleStart() {
    if (busy) return
    setBusy(true)
    setEvaluations([])
    setFirings([])
    abortRef.current = new AbortController()

    const result = await seedBucketHot({
      pattern,
      distinctUsers,
      ingestsPerUser,
      delayMs: 60,
      signal: abortRef.current.signal,
      onProgress: setProgress,
    })

    onLogs(result.logs)
    if (result.pipeline) {
      setEvaluations(result.pipeline.evaluations)
      setFirings(result.pipeline.firings)
    }
    setBusy(false)
    abortRef.current = null
  }

  function handleStop() {
    abortRef.current?.abort()
  }

  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-head">
          <span>Bucket hot seed</span>
          {!config.localMode && (
            <span className="hint" style={{ margin: 0, textTransform: 'none' }}>
              ingest only — enable local mode for firing
            </span>
          )}
        </div>
        <div className="panel-body">
          <p className="hint" style={{ marginTop: 0 }}>
            Continuous high-volume seeding to cross <code>min_occurrences</code> +{' '}
            <code>min_distinct_users</code> and trigger <code>signature_firings</code>.
            Each ingest uses <code>{config.bucketHotDistinctPrefix}*</code> distinct IDs.
          </p>

          <div className="field">
            <div className="field-label">Pattern</div>
            <select
              className="seed-select"
              value={pattern.id}
              disabled={busy}
              onChange={(e) => {
                const next = seedable.find((p) => p.id === e.target.value)
                if (!next) return
                onSelect(next.id)
                const r = recommendedSeedVolume(next.id)
                setDistinctUsers(r.distinctUsers)
                setIngestsPerUser(r.ingestsPerUser)
              }}
            >
              {seedable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.category})
                </option>
              ))}
            </select>
          </div>

          <div className="threshold-grid">
            <div className="stat">
              <div className="k">Min occurrences</div>
              <div className="v">{threshold.minOccurrences}</div>
            </div>
            <div className="stat">
              <div className="k">Min users</div>
              <div className="v">{threshold.minUsers}</div>
            </div>
            <div className="stat">
              <div className="k">Lookback</div>
              <div className="v">{formatLookback(threshold.lookbackMs)}</div>
            </div>
          </div>

          <div className="seed-controls">
            <label className="seed-field">
              <span>Distinct users</span>
              <input
                type="number"
                min={1}
                max={50}
                disabled={busy}
                value={distinctUsers}
                onChange={(e) => setDistinctUsers(Math.max(1, parseInt(e.target.value, 10) || 1))}
              />
            </label>
            <label className="seed-field">
              <span>Ingests per user</span>
              <input
                type="number"
                min={1}
                max={50}
                disabled={busy}
                value={ingestsPerUser}
                onChange={(e) => setIngestsPerUser(Math.max(1, parseInt(e.target.value, 10) || 1))}
              />
            </label>
            <div className="seed-field readonly">
              <span>Total ingests</span>
              <strong>{totalIngests}</strong>
            </div>
            <button type="button" className="btn-secondary" disabled={busy} onClick={resetVolume}>
              Reset volume
            </button>
          </div>

          <div className="trigger-row" style={{ marginTop: 14 }}>
            {!busy ? (
              <button type="button" className="btn-trigger" onClick={handleStart}>
                Start bucket-hot seed
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={handleStop}>
                Stop
              </button>
            )}
            <span
              className={`status-pill status-${progress.phase === 'done' ? 'accepted' : progress.phase === 'error' ? 'failed' : progress.phase === 'idle' ? 'idle' : 'pending'}`}
            >
              <span className="sd" />
              {progress.phase}
            </span>
          </div>

          {busy || progress.phase !== 'idle' ? (
            <div className="seed-progress">
              <div className="seed-progress-bar">
                <div className="seed-progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="hint">{progress.message}</div>
              <div className="stat-grid" style={{ marginTop: 10 }}>
                <div className="stat">
                  <div className="k">Ingested</div>
                  <div className="v">
                    {progress.ingested}/{progress.targetIngests}
                  </div>
                </div>
                <div className="stat">
                  <div className="k">Users</div>
                  <div className="v">
                    {progress.usersDone}/{progress.targetUsers}
                  </div>
                </div>
                <div className="stat">
                  <div className="k">Accepted</div>
                  <div className="v">{progress.accepted}</div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {evaluations.length > 0 && (
        <div className="panel">
          <div className="panel-head">Signature evaluations</div>
          <div className="panel-body" style={{ padding: 0 }}>
            <table className="history-table">
              <thead>
                <tr>
                  <th>Signature</th>
                  <th>Occ</th>
                  <th>Users</th>
                  <th>Fired</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {evaluations.map((e) => (
                  <tr key={e.signature_hash}>
                    <td className="mono">{e.signature_text}</td>
                    <td>{e.occ_count}</td>
                    <td>{e.user_count}</td>
                    <td>
                      <span className={`status-tag ${e.fired ? 'tag-accepted' : 'tag-pending'}`}>
                        {e.fired ? 'yes' : 'no'}
                      </span>
                    </td>
                    <td className="mono">{e.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {firings.length > 0 && (
        <div className="panel">
          <div className="panel-head">signature_firings</div>
          <div className="panel-body" style={{ padding: 0 }}>
            <table className="history-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Pattern</th>
                  <th>Signature</th>
                  <th>Instances</th>
                  <th>Users</th>
                  <th>Fired at</th>
                </tr>
              </thead>
              <tbody>
                {firings.map((f) => (
                  <tr key={f.id}>
                    <td className="mono">{String(f.id).slice(0, 8)}…</td>
                    <td>{f.pattern}</td>
                    <td className="mono">{f.signature_text}</td>
                    <td>{f.instance_count ?? '—'}</td>
                    <td>{f.user_count ?? '—'}</td>
                    <td className="mono">{new Date(f.fired_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
