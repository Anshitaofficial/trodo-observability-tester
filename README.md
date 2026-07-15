# Trodo Observability Pattern Tester

A **standalone** React + TypeScript + Vite app for exercising the **Trodo
observability / Issues detection engine**. It lets you manually fire **one
realistic, production-like scenario per detector**, send it through Trodo's
real ingestion endpoints, and then verify that Trodo generates the matching
`signal_occurrence` in your workspace.

> The goal is **not** to test your own application — it is to test **Trodo's
> detection engine itself**, one supported pattern at a time.

It is completely independent of the main Trodo app: its own folder, its own
`package.json`, its own dev server.

```bash
cd trodo-observability-tester
cp .env.example .env      # then fill in your workspace values (already done for this workspace)
npm install
npm run dev               # http://localhost:5273
```

### Local backend (recommended for v2 pattern testing)

Point the tester at your **local** stack. Enable **local mode** so the tester
runs detectors **in-process** via `backend_app` after each trigger.

```bash
# In trodo-observability-tester/.env
TRODO_INGEST_URL=http://localhost:8001
VITE_LOCAL_MODE=true
VITE_TRODO_API_URL=http://localhost:8002
VITE_TRODO_INGEST_DISPLAY=http://localhost:8001/api/sdk/runs/ingest
VITE_LOCAL_EMBED_WAIT_MS=15000
TRODO_SITE_ID=<your-site-id>
VITE_TRODO_TEAM_ID=23
```

Start services from the **repo root** (forces **local Redis on :6380**, never
shared Upstash — Cloud Run workers cannot race your BullMQ queues):

```bash
# Stop any previous stack first (Ctrl-C).
npm run dev:local-tester
```

This runs `scripts/dev-local-tester.js`, which starts `redis-server` on
`127.0.0.1:6380` and loads `backend/.env.local` so `REDIS_URL` is cleared.
Install Redis if missing: `conda install -c conda-forge redis-server`.

`DATABASE_URL` may still point at shared Postgres for team-23 tester data;
queues are local-only. To refuse cloud DB: put a local `DATABASE_URL` in
`backend/.env.local` and run `ALLOW_PROD_DB=0 npm run dev:local-tester`.

| Process | Port | Role |
|---|---|---|
| local Redis | **6380** | BullMQ only (not Upstash) |
| `backend_sdk` | 8001 | Ingest (`POST /api/sdk/runs/ingest`) |
| `backend_sdk worker` | — | Embeddings + async ingest jobs |
| `backend_app` | 8002 | Read API + **`POST /api/issues/run-sync`** (local v2 scoring) |
| `issues-worker` | 8080 | Local detectors / eval / RLM (isolated from Cloud Run) |

Then:

```bash
cd trodo-observability-tester && npm run dev   # http://localhost:5273
```

**Restart the tester** after changing `.env` (Vite reads env at boot). The header shows a green **Local mode** chip when active.

On each trigger the tester will:
1. Ingest via `localhost:8001`
2. Wait ~15s for embeddings (generation_quality)
3. Call `POST /local-api/api/issues/run-sync` → scores with **v2 code on disk**

You should see `contextual_grounding` (not `context_loss`) in `llm_node_scores`.

> **Note:** Production Cloud Scheduler may still occasionally write old-pattern scores to the shared DB. Local mode ensures your trigger run is scored with v2 immediately.
### Bucket hot seed (volume → firings)

The **Bucket hot seed** tab fires many ingests across distinct users so volume
crosses `min_occurrences` + `min_distinct_users` and writes `signature_firings`.

Requires `VITE_LOCAL_MODE=true` and `backend_app` on port 8002. After seeding,
the tester calls `POST /api/issues/run-pipeline` which runs detect → drain →
evaluate in-process (no separate issues-eval worker needed).

```bash
# CLI equivalent
npm run seed:bucket-hot -- hard-failure
npm run seed:bucket-hot -- rage-click-hot --users=4 --per-user=3
```

Default volumes include headroom above registry thresholds (e.g. 5 ingests /
3 users for `rage_click_hot` which needs 5 occ / 3 users). Distinct IDs are
prefixed `tester-hot-` for scoped evaluation.

### RLM-2 codebase search (verified issues + code evidence)

Intentional buggy tool implementations live under
[`fixtures/buggy-agents/`](fixtures/buggy-agents/README.md). Each Tool Failure
seed names an agent/tool that maps to a defective function in this GitHub repo.

1. Link `Anshitaofficial/trodo-observability-tester` to the team.
2. Map agents (`support-agent`, `knowledge-agent`, `calendar-agent`,
   `billing-agent`, `payments-agent`, `research-agent`, `pricing-agent`) → this repo.
3. Bucket-hot seed the matching Tool Failure pattern.
4. Inspect `rlm_issues` for `verification` / `code_evidence` / `solution`.

---

## What it does

- Lists the **25 detectors actually live in this repo's production code**
  (`backend/services/issues/patterns/`), across the 5 real categories —
  **not** the public docs' 24, which have drifted significantly. See
  [Docs vs. production code](#docs-vs-production-code) below.
- For the selected detector it shows the pattern description, the scenario it
  reproduces, the **expected signal** and **expected signal occurrence**, and
  the dashboard fields that should match.
- **Trigger** fires exactly one scenario. Most detectors need one agent run;
  a couple of real detectors structurally need more than one HTTP call (see
  [Scenario kinds](#scenario-kinds)) — the tester handles that transparently
  behind a single click.
- Shows the full **request payload(s)**, **response payload**, a detailed
  **logs panel** (trigger time, endpoint, headers, HTTP status, latency,
  correlation id, errors), and **event status**.
- Keeps a **trigger history** table with per-row checkboxes so you can tick off
  "signal detected" / "occurrence detected" as you confirm each one in Trodo.
- **One click = exactly one scenario.** There is no batch execution anywhere.

---

## Docs vs. production code

This tester was originally built strictly from the public docs
(`docs.trodo.ai/issues/detectors`, 25 patterns across Tool Failure / Tool
Misuse / Output Quality). Verified directly against this repo's
`backend/services/issues/patterns/` source, the docs have drifted from what's
actually shipped:

- **7 of the 8 documented Tool Misuse patterns** (all but "Parallel when
  serial") were Tier-2 LLM-judged detectors, deliberately removed in commit
  `be11d601` ("Remove Tier-2 (LLM-judged) pattern detection"). They can never
  produce a `signal_occurrence` today, regardless of payload or repeat count.
- The **entire old "Output Quality" family** was also Tier-2 and removed.
- Two categories with **no public-docs equivalent** are live in the code today:
  **Response Quality** (2 patterns) and   **Generation Quality** (7 patterns, alignment v2 unified scorer).
- **UX Rage** (browser telemetry, not agent runs) has only **6** live
  detectors, not 7 — `error_visible` was added and then deleted (`a662acbc`).

This tester's pattern registry follows the **real, current code** (verified
field-for-field against detector source), not the public docs. Current
breakdown — **25 total**:

| Category | Count | Detectors |
|---|---|---|
| Tool Failure | 7 | hard_failure, auth_failure, validation_failure, rate_limit_storm, retry_exhaustion, silent_empty, latency_outlier |
| Tool Misuse | 3 | agent_loop, parallel_when_serial, tool_call_storm |
| Response Quality | 2 | language_mismatch, rephrase_loop |
| UX Rage | 6 | rage_click_hot, dead_zone, form_abandon, exit_intent_burst, scroll_dead_end, slow_lcp |
| Generation Quality | 7 | contextual_grounding, rule_adherence, logical_contradiction, trajectory_confabulation, factual_retention, semantic_echo, refusal_overreach |

See [`src/patterns/index.ts`](./src/patterns/index.ts) for the full drift
notes and [`VERIFICATION.md`](./VERIFICATION.md) for per-pattern verification
steps.

---

## Scenario kinds

Trodo's real detectors don't all key off agent runs, so scenarios have one of
three `kind`s (see [`src/types/index.ts`](./src/types/index.ts)):

| Kind | Used by | What happens on Trigger |
|---|---|---|
| `agent-run` | Most detectors | One `{ run, spans }` POST to `/api/sdk/runs/ingest`. |
| `agent-run-multi` | `rephrase_loop` | Several **sequential** `{ run, spans }` POSTs sharing one `conversation_id` — this detector groups runs by conversation and needs ≥3 "turns" with high token overlap between consecutive turns. |
| `ux-event` | The whole UX Rage family | A session-bootstrap POST (`/api/sdk/track`), then one or more browser-telemetry event POSTs (`/api/events`) — no agent run involved at all. |

Regardless of kind, one click still fires exactly one scenario — multi-step
kinds just mean that scenario's realistic shape requires more than one HTTP
call under the hood. [`services/trigger.ts`](./src/services/trigger.ts)
branches on `pattern.kind` and aggregates the result (latency, span count,
correlation id) into one `TriggerRecord` either way.

---

## How ingestion works (verified against production code)

### Agent runs (`agent-run` / `agent-run-multi`)

| | |
|---|---|
| **Endpoint** | `POST https://sdkapi.trodo.ai/api/sdk/runs/ingest` |
| **Auth** | `X-Trodo-Site-Id: <TRODO_SITE_ID>` header |
| **Body** | `{ run, spans }` |
| **Response** | `{ success, run_id, spans_ingested, billed_units }` |

### Browser telemetry (`ux-event`)

| | |
|---|---|
| **Step 1** | `POST https://sdkapi.trodo.ai/api/sdk/track` — `{ sessionData: { session_id, site_id, user_id, distinct_id } }`. Bootstraps a session row; **`site_id` must be inside the JSON body**, not just a header, because the backend resolves `team_id` from it. |
| **Step 2** | `POST https://sdkapi.trodo.ai/api/events` — `{ event_type: 'auto', event_name, event_category, session_id, user_id, auto_event_data, page_data, element_data, override_data }` for each telemetry event. |
| **Field-name pitfall** | `auto_event_data` uses the real client SDK's **pre-transform** field names (`time_span`, `scroll_depth`, `status`, `lcp`) — NOT the backend's DB/detector column names (`time_span_ms`, `scroll_depth_at_exit`, `status_code`, `lcp_ms`). Get this wrong and the row lands with NULLs in the columns the detectors filter on, silently never qualifying. |

Signals and `signal_occurrences` are generated **asynchronously** by Trodo's
detectors (a 5-minute cron sweep, not real-time on ingest) and are viewed in
the dashboard — no ingest response returns a signal id. The correlation key
you carry into the dashboard is the **run_id** (agent-run), **conversation_id**
(agent-run-multi), or **session_id** (ux-event) — shown in the event panel,
logs, and history.

### The dev proxy / middleware (CORS + secret handling)

The browser never talks to `sdkapi.trodo.ai` directly, and the site id never
enters the client bundle:

- [`vite.config.ts`](./vite.config.ts) proxies `/ingest/*` →
  `https://sdkapi.trodo.ai/*`, injecting the `X-Trodo-Site-Id` header
  server-side. This covers `/api/sdk/runs/ingest` (agent runs) and
  `/api/events` (ux telemetry events) transparently.
- **One exception**: `/api/sdk/track` (ux session bootstrap) needs `site_id`
  *inside the JSON body*, which a header-only proxy can't supply. A dedicated
  server-side middleware (also in `vite.config.ts`) intercepts that one path,
  injects `site_id` into the body from `TRODO_SITE_ID`, and forwards it —
  same "site id never leaves the server" guarantee, just implemented
  differently for this one endpoint.

---

## Configuration

Copy `.env.example` to `.env`:

```bash
# Server-side only — injected by the Vite proxy/middleware, never bundled into the client.
TRODO_SITE_ID=862bf7e1-820d-4d7c-bedc-1698c1db5ee5
TRODO_INGEST_URL=https://sdkapi.trodo.ai

# Client-visible workspace metadata (identifiers, not secrets). Attached to
# every run so occurrences land under the right team.
VITE_TRODO_TEAM_ID=23
VITE_TRODO_ACCOUNT=anshitasingh1
```

- **`TRODO_SITE_ID`** — the bearer/site credential. Find it in the Integration
  Manager: <https://app.trodo.ai/dashboard/integrations>. The provided site id
  `862bf7e1-…` belongs to team **23** / account **anshitasingh1**, so runs
  sent with it automatically land under that workspace.
- `.env` is gitignored; secrets are never committed or hardcoded in source.

---

## Folder structure

```
trodo-observability-tester/
├─ .env(.example)            # workspace credentials + metadata
├─ vite.config.ts            # dev proxy + session-bootstrap middleware
├─ index.html
├─ README.md                 # this file
├─ VERIFICATION.md           # per-pattern verification guide
└─ src/
   ├─ config.ts              # non-secret runtime config (endpoint paths, team, account)
   ├─ types/                 # SpanModel, TraceModel, UxEventModel, PatternScenario (3-kind union)
   ├─ otel/
   │  ├─ ids.ts              # uuid() / shortId()
   │  └─ runIngest.ts        # TraceModel → native { run, spans } wire body
   ├─ payloads/builders/     # reusable payload builders (NO giant JSON blobs)
   │  ├─ metadata.ts         # createMetadata()
   │  ├─ trace.ts            # createTrace()
   │  ├─ span.ts             # createExecution() / createLlmSpan() / createToolSpan() / createRetrievalSpan()
   │  └─ failure.ts          # createFailure()  (error_type / status_code / stack_trace)
   ├─ patterns/              # ONE file per detector (24 total) + registry
   │  ├─ toolFailure/        # 7 scenarios (kind: 'agent-run')
   │  ├─ toolMisuse/         # 3 scenarios (kind: 'agent-run')
   │  ├─ responseQuality/    # 2 scenarios (1x 'agent-run', 1x 'agent-run-multi')
   │  ├─ uxRage/             # 6 scenarios (kind: 'ux-event')
   │  ├─ generationQuality/  # 7 scenarios (kind: 'agent-run') — alignment v2
   │  └─ index.ts            # PATTERNS registry (25 live detectors)
   ├─ services/
   │  ├─ ingest.ts           # sendRun() — agent-run POST + parse status/latency/response
   │  ├─ uxIngest.ts         # bootstrapUxSession() + sendUxEvent() — ux telemetry POSTs
   │  ├─ trigger.ts          # triggerPattern() — branches on scenario kind, aggregates result
   │  └─ logger.ts           # makeLog()
   ├─ components/            # PatternSelector, PatternDetails, EventStatus,
   │  │                        PayloadViewer, LogsPanel, TriggerHistory
   ├─ pages/TesterPage.tsx   # the single page, wires everything together
   ├─ App.tsx / main.tsx
   └─ styles.css
```

---

## How a trigger works (end to end)

1. **`TesterPage`** calls **`triggerPattern(pattern)`** ([services/trigger.ts](./src/services/trigger.ts)),
   which branches on `pattern.kind`.
2. **`agent-run`**: the pattern's `build(ctx)` composes a `TraceModel` from the
   reusable builders (execution root + llm/tool spans carrying the detector's
   signature) → `buildRunIngest` serialises it → `sendRun` POSTs it.
3. **`agent-run-multi`**: `buildTurns(ctx)` returns several `TraceModel`s
   sharing one `conversation_id`; each is built + sent **sequentially**, and
   results (latency, span count) are summed into one record.
4. **`ux-event`**: a session is bootstrapped (`bootstrapUxSession`), then
   `buildEvents(ctx)`'s event(s) are sent one at a time (`sendUxEvent`).
5. The event panel, logs, request/response viewers, and history update
   regardless of kind — showing the aggregate HTTP status, total latency,
   total HTTP calls made, and the right correlation id (run/conversation/
   session). You then verify the `signal_occurrence` in Trodo (see
   `VERIFICATION.md`) and tick the history checkboxes.

## How payloads are generated

No pattern hardcodes a giant JSON blob. Each scenario composes small, typed
builders. Example (`agent-run`):

```ts
createTrace({
  metadata: createMetadata(ctx, 'support-agent'),
  input, output,
  spans: [
    createExecution({ name: 'support-agent', durationMs: 4200, input, output }),
    createLlmSpan({ model: 'gpt-4o', prompt, completion, inputTokens: 214, outputTokens: 28, durationMs: 640 }),
    createToolSpan({
      toolName: 'get_order_status', arguments: { order_id: 'A-100493' },
      httpMethod: 'GET', durationMs: 3400,
      failure: createFailure({ errorType: 'ETIMEDOUT', exceptionType: 'ETIMEDOUT', message: 'timed out after 3000ms' }),
    }),
  ],
})
```

`buildRunIngest` maps those to Trodo's span fields (`kind`, `status`,
`status_code`, `error_type`, `tool_name`, `model`, `input_tokens`, `attributes`,
…). `createToolSpan` also mirrors `arguments`/`result` into
`attributes.input`/`attributes.output` — the real Tool Misuse detectors
(`agent_loop`, `parallel_when_serial`) read tool call data from there, not
from the span's display-only top-level `input`/`output`. Chat prompts and
document lists are arrays; the converter wraps any top-level array as
`{ value: [...] }` because Trodo's `input`/`output` JSONB columns reject a
bare top-level array.

`ux-event` scenarios instead build a `UxEventModel[]` (event name, category,
`autoEventData` in the SDK's exact field names, `pageData`) — see any file in
`src/patterns/uxRage/` for the shape.

## How to add a new scenario

1. Create `src/patterns/<category>/<name>.ts` exporting a `PatternScenario`
   with the appropriate `kind` (copy an existing same-kind file, e.g.
   [hardFailure.ts](./src/patterns/toolFailure/hardFailure.ts) for
   `agent-run`, [rephraseLoop.ts](./src/patterns/responseQuality/rephraseLoop.ts)
   for `agent-run-multi`, or [rageClickHot.ts](./src/patterns/uxRage/rageClickHot.ts)
   for `ux-event`).
2. Fill in the metadata fields (`name`, `description`, `scenario`,
   `expectedSignal`, `expectedSignalOccurrence`, `verifyIn`, `dashboardFields`).
3. Implement `build`/`buildTurns`/`buildEvents` using the builders in
   `src/payloads/builders` (agent-run kinds) or a plain `UxEventModel[]`
   literal (ux-event kind).
4. Register it in [`src/patterns/index.ts`](./src/patterns/index.ts) and
   update the `EXPECTED_PATTERN_COUNT` sanity check.

**Before writing a new scenario, read the actual detector source** in the
main Trodo repo (`backend/services/issues/patterns/<category>/<pattern>.js`)
— the public docs have proven unreliable for exact field names, thresholds,
and even which patterns still exist. Every scenario in this tester was built
by reading detector source directly, not from docs.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the tester on <http://localhost:5273> (with the ingest proxy + session-bootstrap middleware). |
| `npm run build` | Type-check + production build. |
| `npm run preview` | Preview the production build (no proxy — dev only). |

> **Note:** the ingest proxy and session-bootstrap middleware run in the Vite
> **dev** server. Use `npm run dev` for triggering. A static production build
> would need its own proxy/backend to attach `X-Trodo-Site-Id` and inject
> `site_id` into session-bootstrap request bodies.
