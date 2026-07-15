# Buggy fixture: `payments-agent`

| Seeded pattern | Tool | Bug |
|---|---|---|
| Retry exhaustion (`retry-exhaustion`) | `charge_card` | Blind retries on 503 with **bare `fetch`** (no timeout options) |

## Trodo setup

Map agent **`payments-agent`** → this repo, then bucket-hot seed **Retry exhaustion**.
