# Buggy agent fixtures (RLM-2 codebase search)

Intentional defects checked into this repo so Trodo RLM-2 can **search GitHub**, land on the tool function, and write `rlm_issues.code_evidence`.

Map **each agent name below** → this repo in Trodo (Develop → Agents → GitHub mapping). One shared repo is fine.

| Tester pattern | Agent | Tool | Bug type | Why RLM-2 can verify |
|---|---|---|---|---|
| Hard failure | `support-agent` | `get_order_status` | Bare `fetch` (no timeout) | Structural: timeout + `fetch` without options |
| Silent empty | `knowledge-agent` | `search_kb` | Discards KB hits, always empty summary | LLM (success path that lies) |
| Auth failure | `calendar-agent` | `list_events` | Stale token, no refresh, no try/catch | Structural: missing error handling; LLM for auth |
| Validation failure | `billing-agent` | `create_refund` | No amount coercion; null deref on metadata | Structural: null/undefined; LLM for validation |
| Retry exhaustion | `payments-agent` | `charge_card` | Blind retries + bare `fetch` | Structural: timeout / unhandled |
| Rate limit storm | `research-agent` | `web_search` | Unbounded parallel bare `fetch` | Structural: timeout; LLM for throttle |
| Latency outlier | `pricing-agent` | `get_quote` | Artificial stall + bare `fetch` | Structural: timeout / hang |

## How to test

1. Push this repo (you’re on `Anshitaofficial/trodo-observability-tester`).
2. In Trodo team 23, map every agent above → this GitHub repo.
3. Bucket-hot seed the matching pattern (e.g. `hard-failure`, `auth-failure`).
4. Wait for RLM-1 → RLM-2 (`RLM1_SKIP_5F=1` helps for local routing tests).
5. Inspect `rlm_issues`: `verification`, `code_evidence`, `solution`.

Do not “fix” these files without coordinating RLM pipeline tests.
