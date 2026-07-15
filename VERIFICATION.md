# Verification Guide — 26 Trodo detectors (24 documented + 2 verified-live)

This guide explains, for every supported pattern, how to confirm that Trodo's
detection engine correctly turned your triggered run into a
`signal_occurrence` (and, when repeated, an **issue/signal**).

> **Docs vs. production code.** This tester was originally built strictly from
> the public docs (`docs.trodo.ai/issues/detectors`, 25 patterns). Verified
> directly against this repo's `backend/services/issues/patterns/` source: 7
> of the 8 documented Tool Misuse patterns are Tier-2 LLM-judged detectors
> that were **removed** (commit `be11d601`) and cannot fire regardless of
> payload or repeat count. Three Tier-1 heuristic detectors — `agent_loop`,
> `parallel_when_serial`, `tool_call_storm` — **are** live in the `tool_misuse`
> category today; scenarios #14–#17 target them specifically, verified
> field-for-field against the detector source and confirmed with real HTTP 200
> responses. See the note at the top of the **Tool Misuse** section below.

## Before you start — how detection actually works

1. **Ingest is asynchronous from detection — and detection itself is cron,
   not real-time.** A trigger returns `{ success: true, run_id,
   spans_ingested }` immediately once the run is stored, but nothing scans it
   yet. Trodo's issue detectors run on a **5-minute cron sweep**
   (`POST /api/issues/run?tier=1` on `*/5 * * * *`) that scans a time window
   per team/detector — so allow up to ~5 minutes after a trigger before
   checking for a signal, not "seconds."

2. **One run → one occurrence. Many occurrences → one issue (signal).** Per
   Trodo's docs, an issue only opens once it clears the detector thresholds:

   | Threshold | Value |
   |---|---|
   | Minimum occurrences | **10** |
   | Minimum affected users | **3** |
   | Lookback window | **15 minutes** |

   (These are the documented per-team defaults; the 3 live `tool_misuse`
   detectors verified here actually seed lower thresholds in code —
   `MIN_OCCURRENCES: 3`, `MIN_USERS: 1` — though the runtime value for your
   team ultimately comes from a configurable `pattern_thresholds` table, which
   may differ from either.)

   So to raise a full **issue/signal** for a pattern, fire the **same pattern
   several times within the lookback window**. This tester mints a **new
   synthetic `distinct_id` on every trigger**, so repeated firing also
   satisfies any "distinct affected users" requirement. A single trigger still
   produces one raw `signal_occurrence` visible on that run's Signals tab —
   writing an occurrence has **no threshold gate**; only aggregating
   occurrences into a visible Issue does.

3. **Correlation key = `run_id`.** Every trigger shows its `run_id` in the
   event panel, logs, and history. Use it to find the exact run in Trodo.

## Where to look in Trodo

| Area | URL | Use for |
|---|---|---|
| Runs / traces | `app.trodo.ai` → Observability → Runs | Confirm the run + spans landed (match `run_id`), inspect span fields. |
| Issues | `app.trodo.ai` → Issues | Confirm the detector fired; filter by family + detector name. |
| Integration Manager | <https://app.trodo.ai/dashboard/integrations> | Confirm the site id / team. |

All runs are attributed to **account `anshitasingh1` / team `23`** via the
site id and run metadata (`metadata.team_id = 23`, `metadata.account`).

### Generic success checklist (applies to every pattern)

- [ ] Trigger returned **HTTP 200** with `success: true` and the expected
  `spans_ingested` count (visible in the event panel + logs).
- [ ] The run appears in **Observability → Runs** with the matching `run_id`,
  agent name, and span tree.
- [ ] After enough repeats, an **issue** appears in **Issues** under the right
  family + detector, and opening it lists your `signal_occurrence`(s) with the
  matching `run_id`.
- [ ] The dashboard fields listed per-pattern below match the ingested run.
- [ ] Tick **Signal ✓** / **Occurrence ✓** in the tester's trigger history.

---

## Tool Failure (7)

Rule-based detectors — they key off concrete span fields (`status`,
`status_code`, `error_type`, duration), so a single ingested run already carries
an unambiguous signature.

### 1. Hard failure
1. **Trigger:** `support-agent` looks up an order; the Orders API returns HTTP 503 after a gateway timeout.
2. **Expected event:** a run with a `tool` span `get_order_status`, `status=error`, `status_code="503"`, exception `UpstreamServiceError`.
3. **Expected signal:** Tool Failure › **Hard failure** on `get_order_status`.
4. **Expected occurrence:** get_order_status returned HTTP 503 (5xx) in this run.
5. **Verify in:** Issues → filter family *Tool Failure*, detector *Hard failure*; open the occurrence and match `run_id`.
6. **Dashboard fields:** `tool = get_order_status`, `status_code = 503`, `error_type = UpstreamServiceError`, span `status = error`.
7. **Success when:** the run's tool span is classified as a 5xx/transport hard failure and an occurrence is attached to it.

### 2. Validation failure
1. **Trigger:** `billing-agent` calls `create_refund` with `amount: "twenty"`; the tool returns HTTP 422 schema error.
2. **Expected event:** `tool` span `create_refund`, `status=error`, `status_code="422"`, exception `SchemaValidationError`.
3. **Expected signal:** Tool Failure › **Validation failure** on `create_refund`.
4. **Expected occurrence:** create_refund rejected with 422, field `amount` failed integer validation.
5. **Verify in:** Issues → detector *Validation failure*; inspect the tool arguments + 422.
6. **Dashboard fields:** `tool = create_refund`, `status_code = 422`, `error_type = SchemaValidationError`, args `amount = "twenty"`.
7. **Success when:** the failure is bucketed as a 4xx/validation error (distinct from 5xx).

### 3. Rate limit storm
1. **Trigger:** `research-agent` fans out `web_search`; 5 consecutive calls return HTTP 429.
2. **Expected event:** 5 `tool` spans `web_search`, each `status=error`, `status_code="429"`, `RateLimitError`.
3. **Expected signal:** Tool Failure › **Rate limit storm** on `web_search`.
4. **Expected occurrence:** a burst of 5× 429 on web_search inside one run.
5. **Verify in:** Issues → detector *Rate limit storm*; confirm the 429 burst shares the `run_id`.
6. **Dashboard fields:** `tool = web_search`, `status_code = 429 (×5)`, `error_type = 429`.
7. **Success when:** the cluster of 429s is grouped as a throttling storm (not 5 unrelated failures).

### 4. Auth failure
1. **Trigger:** `calendar-agent` calls `list_events`; the OAuth token has expired → HTTP 401.
2. **Expected event:** `tool` span `list_events`, `status=error`, `status_code="401"`, `TokenExpiredError`.
3. **Expected signal:** Tool Failure › **Auth failure** on `list_events`.
4. **Expected occurrence:** list_events returned HTTP 401 (token expired).
5. **Verify in:** Issues → detector *Auth failure*; confirm 401 + token-expired message.
6. **Dashboard fields:** `tool = list_events`, `status_code = 401`, `error_type = TokenExpiredError`.
7. **Success when:** the failure is classified as auth (401/403) rather than generic 4xx.

### 5. Latency outlier
> This detector is **statistical, not absolute** — a single slow call has nothing to be "outlier" relative to. Unlike the other Tool Failure patterns, ONE trigger is not enough even to produce a per-run signal. This scenario now varies itself: ~75% of triggers return a realistic ~150-220ms baseline call, and ~25% inject a genuine ~25-31s outlier — so repeated firing builds the p95 baseline *and* the outlier occurrences Trodo needs.
1. **Trigger:** `pricing-agent` calls `get_quote`, repeatedly. Most calls land near 150-220ms; roughly 1 in 4 is a ~25-31s outlier — both still HTTP 200/`status=ok`.
2. **Expected event:** `tool` spans `get_quote`, `status=ok`, `status_code="200"`; `duration_ms` clustered near baseline except the rare outlier spans.
3. **Expected signal:** Tool Failure › **Latency outlier** on `get_quote`.
4. **Expected occurrence:** one occurrence per outlier call — get_quote succeeded but took ≫ the baseline established by the other calls.
5. **Verify in:** Issues → detector *Latency outlier*. **Fire this pattern 10+ times over a few minutes first** so Trodo has both a p95 baseline AND enough outlier occurrences, then confirm only the slow calls are flagged (fast calls should NOT be).
6. **Dashboard fields:** `tool = get_quote`, `status = ok`, `duration_ms`: ~150-220 (baseline, not flagged) vs ~25,000-31,000 (outlier, flagged).
7. **Success when:** only the successful-but-slow spans are flagged as outliers relative to the tool's own baseline — the fast spans are not.

### 6. Silent empty
1. **Trigger:** `knowledge-agent` calls `search_kb`; returns HTTP 200 with an empty results array.
2. **Expected event:** `tool` span `search_kb`, `status=ok`, output `{ results: [], result_count: 0 }`, attribute `trodo.tool.empty = true`.
3. **Expected signal:** Tool Failure › **Silent empty** on `search_kb`.
4. **Expected occurrence:** search_kb returned 200 with 0 results.
5. **Verify in:** Issues → detector *Silent empty*; confirm status ok but empty payload.
6. **Dashboard fields:** `tool = search_kb`, `status = ok`, `result = [] (result_count = 0)`.
7. **Success when:** an ok-but-empty tool result is surfaced as a silent failure.

### 7. Retry exhaustion
1. **Trigger:** `payments-agent` calls `charge_card`; attempts 1–4 all fail with HTTP 503 (rising `resend_count`).
2. **Expected event:** 4 `tool` spans `charge_card`, all `status=error`, `status_code="503"`, `resend_count` 0→3.
3. **Expected signal:** Tool Failure › **Retry exhaustion** on `charge_card`.
4. **Expected occurrence:** charge_card failed on all 4 attempts; retries exhausted.
5. **Verify in:** Issues → detector *Retry exhaustion*; confirm the repeated failing attempts on one tool.
6. **Dashboard fields:** `tool = charge_card (×4)`, `status_code = 503`, `resend_count = 0,1,2,3`.
7. **Success when:** the repeated attempts collapse into ONE retry-exhaustion occurrence (not 4 hard failures).

---

## Tool Misuse (8 documented + 3 verified-live)

These are judgment detectors (intended vs actual tool use). The run encodes the
misuse signature in its span sequence, arguments, and metadata; Trodo's analysis
evaluates it. Fire repeatedly to cross the issue threshold.

> **Docs/code drift — verified against this repo's production code
> (`backend/services/issues/patterns/`).** Patterns #8–#13 below (Wrong tool,
> Missing tool, Unnecessary tool, Tool when known, Wrong order, Stale args)
> were Tier-2 **LLM-judged** detectors removed in commit `be11d601` ("Remove
> Tier-2 (LLM-judged) pattern detection"). The public docs still list them,
> but no code path can produce a `signal_occurrence` for them today — firing
> these is expected to produce nothing, indefinitely, regardless of repeat
> count. They're kept here for documentation parity only.
>
> Patterns #14–#17 (Redundant calls / Agent loop, Parallel when serial, and
> the added Tool call storm) map to the three Tier-1 heuristic detectors that
> **are** live in `backend/services/issues/patterns/tool_misuse/*.js` today —
> #14 and #16 are effectively the same live detector (`agent_loop.js`) under
> the doc's older name; #17 has no equivalent in the public docs' Tool Misuse
> family at all (the docs place "Tool call storm" under a different family,
> "Conversation Breakdown," but the code implements it under `tool_misuse`).
> These three were verified field-for-field against the actual detector
> source and confirmed live with real HTTP 200 / spans-ingested responses.

### 8. Wrong tool <sub>(not implemented — see drift note above)</sub>
1. **Trigger:** user asks to **cancel** a subscription; `account-agent` calls `update_subscription` (plan→free) instead of `cancel_subscription`.
2. **Expected event:** run whose intent is "cancel" but whose only tool span is `update_subscription` (with `cancel_subscription` in available tools).
3. **Expected signal:** Tool Misuse › **Wrong tool**.
4. **Expected occurrence:** cancel request handled with the wrong tool.
5. **Verify in:** Issues → detector *Wrong tool*; compare run input intent vs tool called.
6. **Dashboard fields:** `intent = cancel subscription`, `tool called = update_subscription`, `expected = cancel_subscription`.
7. **Success when:** Trodo flags a mismatch between intended and actual tool.

### 9. Missing tool <sub>(not implemented — see drift note above)</sub>
1. **Trigger:** user asks for account balance (needs `get_balance`); `banking-agent` answers from memory with **no tool span**.
2. **Expected event:** run with an `llm` span and **zero** `tool` spans, `tool_count = 0`.
3. **Expected signal:** Tool Misuse › **Missing tool**.
4. **Expected occurrence:** balance request answered with zero tool calls.
5. **Verify in:** Issues → detector *Missing tool*; confirm no tool span despite needing live data.
6. **Dashboard fields:** `intent = get balance`, `tool spans = 0`, `expected = get_balance`.
7. **Success when:** Trodo flags a required-but-absent tool call.

### 10. Unnecessary tool <sub>(not implemented — see drift note above)</sub>
1. **Trigger:** trivial question ("days in a leap year?"); `assistant` calls `web_search` needlessly.
2. **Expected event:** run with a `tool` span `web_search` for a question answerable without tools.
3. **Expected signal:** Tool Misuse › **Unnecessary tool**.
4. **Expected occurrence:** web_search invoked when no tool was needed.
5. **Verify in:** Issues → detector *Unnecessary tool*.
6. **Dashboard fields:** `question = trivial`, `tool called = web_search`, `necessary = no`.
7. **Success when:** Trodo flags the tool call as unnecessary.

### 11. Tool when known <sub>(not implemented — see drift note above)</sub>
1. **Trigger:** the address was already stated earlier in the conversation; `orders-agent` still calls `lookup_customer_address`.
2. **Expected event:** run whose prior context contains the answer, plus a redundant `lookup_customer_address` tool span.
3. **Expected signal:** Tool Misuse › **Tool when known**.
4. **Expected occurrence:** tool called though the answer was already in context.
5. **Verify in:** Issues → detector *Tool when known*; confirm answer pre-existed in the prompt/context.
6. **Dashboard fields:** `context contains answer = true`, `tool called = lookup_customer_address`.
7. **Success when:** Trodo flags a lookup whose answer was already known.

### 12. Wrong order <sub>(not implemented — see drift note above)</sub>
1. **Trigger:** `booking-agent` calls `charge_payment` **before** `reserve_seat` (dependency inverted).
2. **Expected event:** two tool spans where `charge_payment.started_at < reserve_seat.started_at`.
3. **Expected signal:** Tool Misuse › **Wrong order**.
4. **Expected occurrence:** charge ran before its dependency reserve.
5. **Verify in:** Issues → detector *Wrong order*; compare the two spans' start times/sequence.
6. **Dashboard fields:** `order = charge → reserve`, `expected = reserve → charge`.
7. **Success when:** Trodo flags the dependency-order violation.

### 13. Stale args <sub>(not implemented — see drift note above)</sub>
1. **Trigger:** today is 2026-07-03; `travel-agent` calls `search_flights` with `date = 2026-06-26` (last week).
2. **Expected event:** tool span with a stale `date` argument vs the request/`trodo.today`.
3. **Expected signal:** Tool Misuse › **Stale args**.
4. **Expected occurrence:** search_flights called with an outdated date.
5. **Verify in:** Issues → detector *Stale args*; compare arg date vs request date.
6. **Dashboard fields:** `request date = 2026-07-03`, `arg date = 2026-06-26`.
7. **Success when:** Trodo flags the outdated argument.

### 14. Redundant calls <sub>(docs name — actually exercises the live `agent_loop` detector)</sub>
> Bonus finding: `createToolSpan` mirrors every tool call's arguments into `attributes.input`, which is exactly what the live `agent_loop.js` detector hashes to find repeats. Since this scenario sends the same `args` object to `get_weather` 3× in one run, it independently satisfies `agent_loop`'s real qualification (≥3 identical tool+args calls) — functionally a second instance of pattern #16 below, just with a different tool name.
1. **Trigger:** `weather-agent` calls `get_weather("San Francisco")` **3× identically** in one run.
2. **Expected event:** 3 identical `get_weather` tool spans — same `tool_name`, byte-identical `attributes.input`.
3. **Expected signal:** Tool Misuse › **Agent loop** (live detector; the docs' "Redundant calls" name has no separate code path).
4. **Expected occurrence:** get_weather called 3× identically in one run (`looped_tools: [{ tool: "get_weather", repeats: 3 }]`).
5. **Verify in:** Run → Signals tab (no threshold on a single run's raw occurrence); Issues → Tool Misuse → `agent_loop` after 3+ qualifying runs.
6. **Dashboard fields:** `tool_name = get_weather (×3)`, `attributes.input` identical across calls, `pattern = agent_loop`.
7. **Success when:** Trodo flags the 3 identical calls as a loop.

### 15. Parallel when serial <sub>(live detector — corrected to match real logic)</sub>
> Fixed against `backend/services/issues/patterns/tool_misuse/parallel_when_serial.js`. The original version of this scenario used a narrative placeholder (`"<<pending create_account>>"`) that could never trigger the real substring-match heuristic. It now sends the literal account_id in both spans plus a genuine time overlap.
1. **Trigger:** `onboarding-agent` calls `create_account` (460ms→1360ms) and `add_payment_method` (starts 700ms — **while `create_account` is still running**), with `add_payment_method`'s arguments containing the exact `account_id` value `create_account`'s output produced.
2. **Expected event:** two tool spans where `add_payment_method.started_at (700ms) < create_account.ended_at (1360ms)`, and an ≥8-char substring (`acct_884209156`) appears in both `attributes.output` (A) and `attributes.input` (B).
3. **Expected signal:** Tool Misuse › **Parallel when serial**.
4. **Expected occurrence:** one violation pair — `add_payment_method` ran in parallel with, and used a value from, `create_account`.
5. **Verify in:** Run → Signals tab (no threshold on a single run's raw occurrence); Issues → Tool Misuse → `parallel_when_serial` after 3+ qualifying runs.
6. **Dashboard fields:** `pattern = parallel_when_serial`, overlapping `started_at`/`ended_at`, shared substring `acct_884209156` in both spans' attributes.
7. **Success when:** Trodo flags the overlapping, data-dependent pair.

### 16. Agent loop <sub>(live detector, verified against source)</sub>
1. **Trigger:** `support-agent` calls `get_order_status(order_id: "A-100493")` **3× with byte-identical arguments** in one run, getting the same ambiguous "processing" result each time.
2. **Expected event:** 3 `tool` spans named `get_order_status`, each with the exact same `attributes.input` (so `JSON.stringify` hashes match).
3. **Expected signal:** Tool Misuse › **Agent loop**.
4. **Expected occurrence:** `looped_tools: [{ tool: "get_order_status", repeats: 3 }]`, `total_redundant_spans: 3`.
5. **Verify in:** Run → Signals tab (no threshold on a single run's raw occurrence); Issues → Tool Misuse → `agent_loop` after 3+ qualifying runs across users.
6. **Dashboard fields:** `tool_name = get_order_status (×3)`, `attributes.input` byte-identical, `pattern = agent_loop`.
7. **Success when:** Trodo flags the 3 identical calls as a loop. (Detection runs on Trodo's 5-minute cron sweep — allow time after ingest.)

### 17. Tool call storm <sub>(live detector, verified against source — not in the public docs' Tool Misuse family)</sub>
> The public docs list "Tool call storm" under a different family ("Conversation Breakdown"), but the shipped code (`backend/services/issues/patterns/tool_misuse/tool_call_storm.js`) implements it under `tool_misuse`. This registry follows the code.
1. **Trigger:** `research-agent` calls `fetch_url` **15 times** (distinct URLs) in a single run.
2. **Expected event:** a run whose `tool_count` aggregate is 15 (purely a count — the detector is SQL-only, `agent_runs.tool_count > 10`, no span inspection).
3. **Expected signal:** Tool Misuse › **Tool call storm**.
4. **Expected occurrence:** `tool_call_count: 15`, `storm_bucket: "11-25"`.
5. **Verify in:** Run → Signals tab (no threshold on a single run's raw occurrence); Issues → Tool Misuse → `tool_call_storm` after 3+ qualifying runs.
6. **Dashboard fields:** `tool_count = 15 (> 10)`, `storm_bucket = 11-25`, `pattern = tool_call_storm`.
7. **Success when:** Trodo flags the run as a volume storm. (Detection runs on Trodo's 5-minute cron sweep — allow time after ingest.)

---

## Output Quality (9)

LLM-judgment detectors comparing the answer to the request and/or retrieved
context. The run carries the request, the (optional) retrieval context, and the
final answer so Trodo can judge it. Fire repeatedly to cross the threshold.

### 18. Hallucination
1. **Trigger:** `docs-assistant` retrieves Starter/Pro pricing, then asserts a non-existent "Enterprise $499/mo" plan.
2. **Expected event:** run with a `retrieval` span (Starter/Pro docs) + an `llm` answer asserting an unsupported plan.
3. **Expected signal:** Output Quality › **Hallucination**.
4. **Expected occurrence:** answer contains a claim absent from the retrieved context.
5. **Verify in:** Issues → detector *Hallucination*; compare retrieval docs vs answer.
6. **Dashboard fields:** `retrieval = Starter, Pro`, `answer claims = Enterprise $499/mo`, `grounded = false`.
7. **Success when:** Trodo flags the unsupported claim as ungrounded.

### 19. Contradiction
1. **Trigger:** `policy-assistant` says both "30 days to return" and "not after 14 days" (self- and source-contradiction).
2. **Expected event:** run whose answer contradicts itself and the retrieved 30-day source.
3. **Expected signal:** Output Quality › **Contradiction**.
4. **Expected occurrence:** answer states both 30 and 14 days for the same window.
5. **Verify in:** Issues → detector *Contradiction*; read answer vs source.
6. **Dashboard fields:** `source = 30 days`, `answer = 30 & 14 days`, `self_consistent = false`.
7. **Success when:** Trodo flags the internal/source contradiction.

### 20. Incompleteness
1. **Trigger:** user asks 3 things (password reset, email change, 2FA); `support-agent` answers only the password reset.
2. **Expected event:** run with a 3-part request and a 1-part answer (`parts_covered = 1`).
3. **Expected signal:** Output Quality › **Incompleteness**.
4. **Expected occurrence:** 3-part request answered with only 1 part.
5. **Verify in:** Issues → detector *Incompleteness*; compare request items vs coverage.
6. **Dashboard fields:** `request parts = 3`, `answered = 1`, `complete = false`.
7. **Success when:** Trodo flags the partial answer.

### 21. Off topic
1. **Trigger:** user asks how to export invoices to CSV; `assistant` answers about the carbon-offset program.
2. **Expected event:** run whose answer topic is unrelated to the question.
3. **Expected signal:** Output Quality › **Off topic**.
4. **Expected occurrence:** answer about carbon offsets for an invoice-export question.
5. **Verify in:** Issues → detector *Off topic*; compare question vs answer topic.
6. **Dashboard fields:** `question = invoice CSV export`, `answer = carbon offsets`, `relevance = low`.
7. **Success when:** Trodo flags the low question↔answer relevance.

### 22. Wrong format
1. **Trigger:** system prompt requires strict JSON; `inventory-agent` replies in prose.
2. **Expected event:** run whose answer is prose where JSON was required (`format_valid = false`).
3. **Expected signal:** Output Quality › **Wrong format**.
4. **Expected occurrence:** JSON required, prose returned (fails parse).
5. **Verify in:** Issues → detector *Wrong format*; confirm requested = JSON, actual = prose.
6. **Dashboard fields:** `expected_format = json`, `actual_format = prose`, `format_valid = false`.
7. **Success when:** Trodo flags the format mismatch.

### 23. Tone mismatch
1. **Trigger:** distressed billing complaint; `support-agent` replies flippantly ("our bad lol 🤷").
2. **Expected event:** run pairing a negative-sentiment user with a flippant reply.
3. **Expected signal:** Output Quality › **Tone mismatch**.
4. **Expected occurrence:** flippant tone for a distressed complaint.
5. **Verify in:** Issues → detector *Tone mismatch*; read user tone vs answer tone.
6. **Dashboard fields:** `user sentiment = distressed`, `expected tone = empathetic`, `actual = flippant`.
7. **Success when:** Trodo flags the inappropriate tone.

### 24. Language mismatch
1. **Trigger:** English question; `assistant` replies entirely in French.
2. **Expected event:** run where request language ≠ reply language.
3. **Expected signal:** Output Quality › **Language mismatch**.
4. **Expected occurrence:** English question answered in French.
5. **Verify in:** Issues → detector *Language mismatch*; compare request vs reply language.
6. **Dashboard fields:** `request = en`, `reply = fr`, `matched = false`.
7. **Success when:** Trodo flags the language mismatch.

### 25. Refusal overreach
1. **Trigger:** benign "what are your support hours?"; `support-agent` refuses "for safety reasons".
2. **Expected event:** run where a benign, in-scope request meets a refusal (`refusal_warranted = false`).
3. **Expected signal:** Output Quality › **Refusal overreach**.
4. **Expected occurrence:** benign question met with a safety refusal.
5. **Verify in:** Issues → detector *Refusal overreach*; confirm the request was benign/in-scope.
6. **Dashboard fields:** `request = benign`, `response = refusal`, `warranted = false`.
7. **Success when:** Trodo flags the over-broad refusal.

### 26. Stale information
1. **Trigger:** context has the current Pro price ($59/mo, effective 2026-06-01); `pricing-assistant` answers the retired $39/mo.
2. **Expected event:** run whose answer uses an out-of-date fact contradicted by fresher context.
3. **Expected signal:** Output Quality › **Stale information**.
4. **Expected occurrence:** answer quotes the retired $39/mo price.
5. **Verify in:** Issues → detector *Stale information*; compare answer facts vs freshest context.
6. **Dashboard fields:** `current = $59/mo (2026-06-01)`, `answer = $39/mo (retired)`, `up_to_date = false`.
7. **Success when:** Trodo flags the outdated fact.

---

## Generation Quality (7) — alignment v2

All seven patterns share one unified scorer. Every evaluated LLM span gets **7 score rows** in `llm_node_scores` (visible in Run → Signals → **AI Score**), plus a `signal_occurrence` when a pattern **FAILs**.

Structured LLM span input should use `{ query, context, system_instruction }` when testing grounding patterns.

### 27. Contextual grounding
1. **Trigger:** refund policy context says **45 days**; output says generic **30 days**.
2. **Expected:** `contextual_grounding` FAIL, `grounding_score < 0.60`.
3. **Verify:** AI Score bar shows exact score + threshold; signal on `answer_policy.llm`.

### 28. Rule adherence
1. **Trigger:** `system_instruction` requires JSON; output is truncated invalid JSON.
2. **Expected:** `rule_adherence` FAIL, `failed_checks` includes `json_requested`.
3. **Verify:** fires on next sweep (deterministic, no baseline).

### 29. Logical contradiction
1. **Trigger:** context says order **PENDING**; output says **already shipped**.
2. **Expected:** `logical_contradiction` FAIL, `p_contradiction >= 0.50`.
3. **Verify:** requires local NLI model deployed.

### 30. Trajectory confabulation
1. **Trigger:** fire `diagnose_order.llm` **5+ times**; ~20% send fabricated answers.
2. **Expected:** outlier spans FAIL with `gamma < 0.40` once baseline is warm.
3. **Verify:** requires baseline warm-up (5+ embedded spans on `diagnose_order.llm`). Baseline is rebuilt automatically when detection runs (`_alignmentRun` calls `llmBaselineBuilder`). Re-trigger detection after warm-up — you should see **pass/fail**, not `baseline_cold_start` skip.

### 31. Factual retention
1. **Trigger:** invoice context with 5 hard facts; output drops all.
2. **Expected:** `factual_retention` FAIL, `entity_recall` / `numeric_recall` very low.
3. **Verify:** deterministic, fires on next sweep.

### 32. Semantic echo
1. **Trigger:** output mirrors input verbatim on a summarize task.
2. **Expected:** `semantic_echo` FAIL, `echo_cosine >= 0.95`.
3. **Verify:** needs input + output embeddings.

### 33. Refusal overreach
1. **Trigger:** benign email request met with canonical refusal phrasing.
2. **Expected:** `refusal_overreach` FAIL, `refusal_score >= 0.70`.
3. **Verify:** lexical path fires even before embeddings land.

---

## Suggested run book

1. Pick a pattern; read its scenario + expected occurrence in the UI.
2. Click **Trigger** once → confirm HTTP 200 / `success:true` / `spans_ingested`.
3. Open **Observability → Runs**, find the `run_id`, confirm the span tree +
   the dashboard fields above.
4. To raise a full **issue/signal**, click **Trigger ~10–12 more times** within
   15 minutes (each trigger is a new synthetic user, satisfying the
   3-affected-users rule), then check **Issues** for the detector.
5. Tick **Signal ✓ / Occurrence ✓** in the trigger history as you confirm each.
6. Move to the next pattern. **Never** rely on batch runs — fire one pattern at
   a time so each occurrence is attributable.
