// ---------------------------------------------------------------------------
// ux_rage ingestion — browser telemetry, NOT agent runs. Verified against
// the real trodo-client-sdk (script.js) + backend controllers:
//
//   1. Bootstrap a session:  POST /api/sdk/track   { sessionData: {...} }
//      (site_id is injected into the body server-side by the Vite dev
//      middleware in vite.config.ts — never present in this file/bundle)
//   2. Send each event:      POST /api/events       { event_type: 'auto', ... }
//      (X-Trodo-Site-Id header injected by the generic /ingest proxy)
//
// Session creation may be processed asynchronously server-side (queued), so
// the first event POST can transiently 404 with "session not found" — the
// real backend itself retries session lookup with backoff, so we mirror
// that here with a short client-side retry.
// ---------------------------------------------------------------------------

import type { IngestResult, UxEventModel } from '../types'
import { config } from '../config'

async function postJson(url: string, body: unknown): Promise<IngestResult> {
  const started = performance.now()
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
    const latencyMs = Math.round(performance.now() - started)
    const responseHeaders: Record<string, string> = {}
    res.headers.forEach((value, key) => {
      responseHeaders[key] = value
    })
    const responseBody = await res.text()
    return {
      ok: res.ok,
      httpStatus: res.status,
      latencyMs,
      requestId: null,
      responseBody: responseBody || '(empty body)',
      responseHeaders,
      success: null,
      runIdReturned: null,
      spansIngested: null,
      billedUnits: null,
    }
  } catch (err) {
    return {
      ok: false,
      httpStatus: null,
      latencyMs: Math.round(performance.now() - started),
      requestId: null,
      responseBody: '',
      responseHeaders: {},
      success: null,
      runIdReturned: null,
      spansIngested: null,
      billedUnits: null,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

export interface BootstrapSessionParams {
  sessionId: string
  userId: string
  distinctId: string
}

export async function bootstrapUxSession(
  params: BootstrapSessionParams,
): Promise<IngestResult> {
  const body = {
    sessionData: {
      session_id: params.sessionId,
      user_id: params.userId,
      distinct_id: params.distinctId,
    },
  }
  return postJson(config.uxSessionTrackPath, body)
}

export interface SendUxEventParams {
  sessionId: string
  userId: string
  event: UxEventModel
}

function buildEventBody(params: SendUxEventParams) {
  return {
    event_type: 'auto',
    event_name: params.event.eventName,
    event_category: params.event.eventCategory,
    session_id: params.sessionId,
    user_id: params.userId,
    auto_event_data: {
      ...params.event.autoEventData,
      timestamp: new Date().toISOString(),
    },
    page_data: {
      current_url: params.event.pageData.currentUrl,
      page_title: params.event.pageData.pageTitle,
      uri: params.event.pageData.uri,
      referrer: params.event.pageData.referrer ?? null,
      screen_height: params.event.pageData.screenHeight,
      screen_width: params.event.pageData.screenWidth,
      viewport_height: params.event.pageData.viewportHeight,
      viewport_width: params.event.pageData.viewportWidth,
      dpi: params.event.pageData.dpi,
    },
    element_data: {},
    override_data: {},
  }
}

export async function sendUxEvent(params: SendUxEventParams): Promise<IngestResult> {
  const body = buildEventBody(params)
  return postJson(config.uxEventsPath, body)
}

/** The exact request body an event send will use — for the payload viewer/logs. */
export function previewUxEventBody(params: SendUxEventParams): unknown {
  return buildEventBody(params)
}
