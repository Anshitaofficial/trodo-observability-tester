import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Trodo's ingestion host is `https://sdkapi.trodo.ai`. The native run-ingest
// endpoint the official trodo-node SDK uses is:
//   POST https://sdkapi.trodo.ai/api/sdk/runs/ingest
//   X-Trodo-Site-Id: ${TRODO_SITE_ID}
//   Content-Type: application/json
//   body: { run, spans }
// (verified against the published SDK source + a live 200 from the endpoint).
//
// We proxy it through the Vite dev server so that:
//   1. The browser is not blocked by CORS on the cross-origin ingestion host.
//   2. The site ID is injected server-side and never shipped in the client
//      bundle. The browser only ever talks to a same-origin path.
//
// The frontend POSTs `{ run, spans }` JSON to `/ingest/api/sdk/runs/ingest`;
// this proxy strips the `/ingest` prefix and forwards to
// `https://sdkapi.trodo.ai/api/sdk/runs/ingest` with the site-id header. The
// same generic proxy also transparently handles `/ingest/api/events` (ux_rage
// browser-telemetry events) — that endpoint only needs the header, not a
// body-level site_id.
//
// ONE exception: `/api/sdk/track` (ux_rage session bootstrap) resolves its
// team from a `site_id` field INSIDE the JSON body (`sessionData.site_id`),
// not from a header — so the generic header-only proxy can't supply it
// without exposing the site id to the browser bundle. A dedicated
// server-side middleware below injects it into the body before forwarding,
// keeping the same "site id never leaves the server" invariant as the main
// proxy.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const siteId = env.TRODO_SITE_ID ?? ''
  const target = env.TRODO_INGEST_URL ?? 'https://sdkapi.trodo.ai'
  const localApi = env.VITE_TRODO_API_URL ?? 'http://localhost:8002'
  const targetIsLocalHttp = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(target)
  const localApiIsHttp = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(localApi)

  if (targetIsLocalHttp) {
    console.log(`[trodo-tester] ingest proxy → ${target}`)
  }
  if (env.VITE_LOCAL_MODE === 'true') {
    console.log(`[trodo-tester] local detection proxy → ${localApi}`)
  }

  return {
    plugins: [
      react(),
      {
        name: 'trodo-session-bootstrap-proxy',
        configureServer(server) {
          // Registered directly in configureServer (not returned as a
          // post-hook), so per Vite's plugin ordering this middleware runs
          // BEFORE the generic `/ingest` proxy below — it fully handles
          // `/ingest/api/sdk/track` itself and never falls through.
          server.middlewares.use('/ingest/api/sdk/track', (req, res) => {
            if (req.method !== 'POST') {
              res.statusCode = 405
              res.end('Method Not Allowed')
              return
            }
            let raw = ''
            req.on('data', (chunk) => {
              raw += chunk
            })
            req.on('end', () => {
              void (async () => {
                try {
                  const body = raw ? JSON.parse(raw) : {}
                  if (body.sessionData && !body.sessionData.site_id) {
                    body.sessionData.site_id = siteId
                  }
                  const upstream = await fetch(`${target}/api/sdk/track`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'X-Trodo-Site-Id': siteId,
                    },
                    body: JSON.stringify(body),
                  })
                  const text = await upstream.text()
                  res.statusCode = upstream.status
                  res.setHeader(
                    'Content-Type',
                    upstream.headers.get('content-type') || 'application/json',
                  )
                  res.end(text)
                } catch (err) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json')
                  res.end(
                    JSON.stringify({
                      error: 'proxy_error',
                      message: err instanceof Error ? err.message : String(err),
                    }),
                  )
                }
              })()
            })
          })
        },
      },
    ],
    server: {
      port: 5273,
      proxy: {
        '/local-api': {
          target: localApi,
          changeOrigin: true,
          secure: !localApiIsHttp,
          rewrite: (path) => path.replace(/^\/local-api/, ''),
        },
        '/ingest': {
          target,
          changeOrigin: true,
          secure: !targetIsLocalHttp,
          rewrite: (path) => path.replace(/^\/ingest/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              if (siteId) {
                proxyReq.setHeader('X-Trodo-Site-Id', siteId)
              }
            })
          },
        },
      },
    },
  }
})
