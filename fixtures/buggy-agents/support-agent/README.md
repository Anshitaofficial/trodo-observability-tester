# Buggy fixture: `support-agent`

Intentional defects for Trodo RLM-2 **verified** codebase search.

| Seeded pattern | Tool | Bug |
|---|---|---|
| Hard failure (`hard-failure`) | `get_order_status` | `get_order_status` calls `fetch(url)` with **no timeout options** → `ETIMEDOUT` after ~3000ms |

## Files

- `tools/orders.ts` — **primary defect**: bare `fetch` inside `get_order_status` (tool name RLM-2 navigates to)
- `orders-client.ts` — same pattern for path/stacktrace signals

## Trodo setup

1. Link GitHub repo `Anshitaofficial/trodo-observability-tester` for team 23
2. Register agent **`support-agent`** under Develop → Agents
3. Map **`support-agent`** → this repo
4. Bucket-hot seed **Hard failure** in the tester

Expect RLM-2: `verified=true` with `code_evidence` pointing at `tools/orders.ts` / bare `fetch(...)`.
