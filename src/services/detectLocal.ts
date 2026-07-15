// Local in-process detection — bypasses shared production BullMQ worker.
// Requires backend_app with POST /api/issues/run-sync (NODE_ENV=development).

import { config } from '../config'
import type { LogEntry } from '../types'
import { makeLog } from './logger'

export interface LocalDetectParams {
  teamId: string
  category?: string
  pattern?: string
  /** Wait for embed worker before scoring (generation_quality). */
  embedWaitMs?: number
}

export interface LocalDetectResult {
  ok: boolean
  httpStatus: number | null
  patternsRun: number
  body: string
  error?: string
}

export async function runLocalDetection(
  params: LocalDetectParams,
  logs: LogEntry[],
): Promise<LocalDetectResult> {
  if (!config.localMode) {
    return { ok: false, httpStatus: null, patternsRun: 0, body: '', error: 'local mode disabled' }
  }

  const url = config.localDetectPath
  const body = {
    team_id: parseInt(params.teamId, 10),
    category: params.category,
    pattern: params.pattern,
    embed_wait_ms: params.embedWaitMs ?? config.localEmbedWaitMs,
  }

  logs.push(
    makeLog('info', `Local detection → ${url}`, {
      category: params.category,
      pattern: params.pattern,
      embedWaitMs: body.embed_wait_ms,
    }),
  )

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    let patternsRun = 0
    try {
      const parsed = text ? JSON.parse(text) : {}
      patternsRun = typeof parsed.patterns_run === 'number' ? parsed.patterns_run : 0
    } catch {
      /* ignore */
    }

    if (res.ok) {
      logs.push(
        makeLog('success', `Local detection complete (${patternsRun} pattern job(s))`, {
          httpStatus: res.status,
          responseBody: text.slice(0, 500),
        }),
      )
    } else {
      logs.push(
        makeLog('error', `Local detection failed: HTTP ${res.status}`, {
          responseBody: text.slice(0, 500),
        }),
      )
    }

    return { ok: res.ok, httpStatus: res.status, patternsRun, body: text }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    logs.push(makeLog('error', `Local detection request failed: ${message}`))
    return { ok: false, httpStatus: null, patternsRun: 0, body: '', error: message }
  }
}
