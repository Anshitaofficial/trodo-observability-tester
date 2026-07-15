// ---------------------------------------------------------------------------
// The ingestion service. Sends ONE run to the documented Trodo native
// run-ingest endpoint (via the same-origin Vite proxy) and reports back the
// HTTP outcome, latency, and the response fields Trodo returns
// (`success`, `run_id`, `spans_ingested`, `billed_units`).
//
// NOTE: the ingest response confirms the run was stored and counts the spans.
// It does NOT return signal ids — signals and signal_occurrences are generated
// ASYNCHRONOUSLY by Trodo's detectors and are viewed in the dashboard. The
// correlation key you carry into the dashboard is the run_id.
// ---------------------------------------------------------------------------

import type { IngestResult } from '../types'
import { config } from '../config'

const REQUEST_ID_HEADERS = [
  'x-request-id',
  'x-trodo-request-id',
  'request-id',
  'x-amzn-requestid',
  'cf-ray',
]

function pickRequestId(headers: Headers): string | null {
  for (const h of REQUEST_ID_HEADERS) {
    const v = headers.get(h)
    if (v) return v
  }
  return null
}

export interface IngestParams {
  body: unknown
  /** Called immediately before the fetch, with the exact request details. */
  onRequest?: (req: {
    url: string
    method: string
    headers: Record<string, string>
    body: unknown
  }) => void
}

export async function sendRun(params: IngestParams): Promise<IngestResult> {
  const url = config.ingestPath
  const method = 'POST'
  // Headers the browser sends to the proxy. The proxy adds `X-Trodo-Site-Id`
  // server-side (never exposed to the browser).
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  params.onRequest?.({
    url: config.documentedEndpoint,
    method,
    headers: { ...headers, [config.authHeaderName]: config.siteIdMasked },
    body: params.body,
  })

  const started = performance.now()
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: JSON.stringify(params.body),
    })
    const latencyMs = Math.round(performance.now() - started)

    const responseHeaders: Record<string, string> = {}
    res.headers.forEach((value, key) => {
      responseHeaders[key] = value
    })

    const responseBody = await res.text()

    let parsed: Record<string, unknown> = {}
    try {
      parsed = responseBody ? JSON.parse(responseBody) : {}
    } catch {
      /* non-JSON body */
    }

    return {
      ok: res.ok,
      httpStatus: res.status,
      latencyMs,
      requestId: pickRequestId(res.headers),
      responseBody: responseBody || '(empty body)',
      responseHeaders,
      success: typeof parsed.success === 'boolean' ? parsed.success : null,
      runIdReturned: typeof parsed.run_id === 'string' ? parsed.run_id : null,
      spansIngested:
        typeof parsed.spans_ingested === 'number' ? parsed.spans_ingested : null,
      billedUnits:
        typeof parsed.billed_units === 'number' ? parsed.billed_units : null,
    }
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started)
    return {
      ok: false,
      httpStatus: null,
      latencyMs,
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
