# Buggy fixture: `pricing-agent`

| Seeded pattern | Tool | Bug |
|---|---|---|
| Latency outlier (`latency-outlier`) | `get_quote` | Artificial stall + bare `fetch` (hangs far past p95) |

## Trodo setup

Map agent **`pricing-agent`** → this repo, then bucket-hot seed **Latency outlier** (needs baseline volume first).
