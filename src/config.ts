// Runtime configuration for the tester.
//
// The site ID (auth token) is intentionally NOT exposed here — the Vite dev
// proxy injects it server-side (see vite.config.ts) as the `X-Trodo-Site-Id`
// header. The browser only knows the same-origin ingestion path and the
// non-secret workspace identifiers.

function readEnv(key: string): string | undefined {
  if (typeof import.meta !== 'undefined' && import.meta.env?.[key] != null) {
    return String(import.meta.env[key])
  }
  if (typeof process !== 'undefined' && process.env?.[key] != null) {
    return String(process.env[key])
  }
  return undefined
}

const localMode = readEnv('VITE_LOCAL_MODE') === 'true'

/** Browser: same-origin. Node CLI (tsx): hit Vite dev server proxy. */
const apiBase =
  readEnv('VITE_TESTER_BASE_URL') ??
  (typeof window !== 'undefined' ? '' : 'http://localhost:5273')

export const config = {
  /** When true, ingest + detection use local backend (see .env). */
  localMode,

  apiBase,

  /** Same-origin path the browser POSTs run-ingest bodies to. Proxied to Trodo. */
  ingestPath: `${apiBase}/ingest/api/sdk/runs/ingest`,

  /** Shown in the header — actual upstream ingest target. */
  documentedEndpoint:
    readEnv('VITE_TRODO_INGEST_DISPLAY') ??
    (localMode
      ? 'http://localhost:8001/api/sdk/runs/ingest'
      : 'https://sdkapi.trodo.ai/api/sdk/runs/ingest'),

  /** Same-origin proxy to backend_app for in-process detection. */
  localDetectPath: `${apiBase}/local-api/api/issues/run-sync`,

  /** Full detect → drain → evaluate → firings (bucket-hot seeding). */
  localPipelinePath: `${apiBase}/local-api/api/issues/run-pipeline`,

  /** Prefix for distinct_ids created by bucket-hot seeding (filters eval scope). */
  bucketHotDistinctPrefix: 'tester-hot-',

  /** Ms to wait for embed worker before run-sync (generation_quality). */
  localEmbedWaitMs: parseInt(readEnv('VITE_LOCAL_EMBED_WAIT_MS') ?? '15000', 10),

  /**
   * ux_rage (browser telemetry) paths. Session bootstrap goes through a
   * dedicated Vite middleware (injects site_id into the body server-side);
   * events go through the same generic `/ingest` proxy as agent runs.
   */
  uxSessionTrackPath: `${apiBase}/ingest/api/sdk/track`,
  uxEventsPath: `${apiBase}/ingest/api/events`,
  documentedUxSessionTrackEndpoint: localMode
    ? 'http://localhost:8001/api/sdk/track'
    : 'https://sdkapi.trodo.ai/api/sdk/track',
  documentedUxEventsEndpoint: localMode
    ? 'http://localhost:8001/api/events'
    : 'https://sdkapi.trodo.ai/api/events',

  /** Workspace scoping — attached to every run as metadata. */
  teamId: readEnv('VITE_TRODO_TEAM_ID') ?? '23',
  account: readEnv('VITE_TRODO_ACCOUNT') ?? 'anshitasingh1',

  /**
   * Auth header name + a masked value for the UI. The real site ID lives only
   * in the proxy (never in the browser bundle).
   */
  authHeaderName: 'X-Trodo-Site-Id',
  siteIdMasked: '••••••••-•••• (injected by proxy from TRODO_SITE_ID)',

  /** Service/app name reported in run metadata. */
  serviceName: 'trodo-observability-tester',
} as const

export type AppConfig = typeof config
