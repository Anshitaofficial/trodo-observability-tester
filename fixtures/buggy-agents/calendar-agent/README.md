# Buggy fixture: `calendar-agent`

| Seeded pattern | Tool | Bug |
|---|---|---|
| Auth failure (`auth-failure`) | `list_events` | Uses a stale OAuth token with **no refresh on 401** and **no try/catch** |

## Trodo setup

Map agent **`calendar-agent`** → this repo, then bucket-hot seed **Auth failure**.
