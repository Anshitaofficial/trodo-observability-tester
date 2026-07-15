# Buggy fixture: `support-agent`

Intentional defects for Trodo RLM-2 **verified** codebase search.

| Seeded pattern | Tool | Bug |
|---|---|---|
| Hard failure (`hard-failure`) | `get_order_status` | `OrdersClient.getStatus` calls `fetch(url)` with **no timeout options** → `ETIMEDOUT` after ~3000ms |

## Files

- `orders-client.ts` — HTTP client with bare `fetch` (the defect RLM-2 should cite)
- `tools/orders.ts` — tool wrapper named `get_order_status`

## Trodo setup

1. Link GitHub repo `Anshitaofficial/trodo-observability-tester` for team 23
2. Register agent **`support-agent`** under Develop → Agents
3. Map **`support-agent`** → this repo
4. Bucket-hot seed **Hard failure** in the tester

Expect RLM-2: `verified=true` with `code_evidence` pointing at `orders-client.ts` / `fetch(...)`.
