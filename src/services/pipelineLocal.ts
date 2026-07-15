// Local full pipeline — detect, drain, evaluate signatures, return firings.

import { config } from '../config'
import type { LogEntry } from '../types'
import { makeLog } from './logger'

export interface PipelineEvalResult {
  signature_text: string
  signature_hash: string
  category: string
  pattern: string
  occ_count: number
  user_count: number
  fired: boolean
  reason: string | null
  instance_count: number | null
  eval_user_count: number | null
}

export interface PipelineFiring {
  id: string
  category: string
  pattern: string
  signature_text: string
  fired_at: string
  instance_count: number | null
  user_count: number | null
}

export interface PipelineResult {
  ok: boolean
  httpStatus: number | null
  occurrencesWritten: number
  signaturesEvaluated: number
  evaluations: PipelineEvalResult[]
  firings: PipelineFiring[]
  firingsCount: number
  body: string
  error?: string
}

export interface PipelineParams {
  teamId: string
  category?: string
  pattern?: string
  embedWaitMs?: number
  lookbackMs?: number
  distinctIdPrefix?: string
}

export async function runLocalPipeline(
  params: PipelineParams,
  logs: LogEntry[],
): Promise<PipelineResult> {
  if (!config.localMode) {
    return {
      ok: false,
      httpStatus: null,
      occurrencesWritten: 0,
      signaturesEvaluated: 0,
      evaluations: [],
      firings: [],
      firingsCount: 0,
      body: '',
      error: 'local mode disabled — set VITE_LOCAL_MODE=true and run backend_app + issues-worker',
    }
  }

  const url = config.localPipelinePath
  const body = {
    team_id: parseInt(params.teamId, 10),
    category: params.category,
    pattern: params.pattern,
    embed_wait_ms: params.embedWaitMs ?? 0,
    lookback_ms: params.lookbackMs,
    distinct_id_prefix: params.distinctIdPrefix ?? config.bucketHotDistinctPrefix,
  }

  logs.push(
    makeLog('info', `Pipeline → ${url}`, {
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
    let parsed: Record<string, unknown> = {}
    try {
      parsed = text ? JSON.parse(text) : {}
    } catch {
      /* keep raw */
    }

    const evaluations = (Array.isArray(parsed.evaluations) ? parsed.evaluations : []) as PipelineEvalResult[]
    const firings = (Array.isArray(parsed.firings) ? parsed.firings : []) as PipelineFiring[]
    const occurrencesWritten =
      typeof parsed.occurrences_written === 'number' ? parsed.occurrences_written : 0
    const signaturesEvaluated =
      typeof parsed.signatures_evaluated === 'number' ? parsed.signatures_evaluated : 0
    const firingsCount =
      typeof parsed.firings_count === 'number' ? parsed.firings_count : firings.length

    if (res.ok) {
      const fired = evaluations.filter((e) => e.fired)
      logs.push(
        makeLog('success', `Pipeline complete — ${occurrencesWritten} occ written, ${fired.length} signature(s) fired`, {
          httpStatus: res.status,
          firingsCount,
          firedSignatures: fired.map((e) => e.signature_text),
        }),
      )
    } else {
      logs.push(makeLog('error', `Pipeline failed: HTTP ${res.status}`, { responseBody: text.slice(0, 500) }))
    }

    return {
      ok: res.ok,
      httpStatus: res.status,
      occurrencesWritten,
      signaturesEvaluated,
      evaluations,
      firings,
      firingsCount,
      body: text,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    logs.push(makeLog('error', `Pipeline request failed: ${message}`))
    return {
      ok: false,
      httpStatus: null,
      occurrencesWritten: 0,
      signaturesEvaluated: 0,
      evaluations: [],
      firings: [],
      firingsCount: 0,
      body: '',
      error: message,
    }
  }
}
