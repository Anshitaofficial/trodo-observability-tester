# Buggy fixture: `research-agent`

| Seeded pattern | Tool | Bug |
|---|---|---|
| Rate limit storm (`rate-limit-storm`) | `web_search` | Unbounded parallel bare `fetch`s (no throttle / timeout) |

## Trodo setup

Map agent **`research-agent`** → this repo, then bucket-hot seed **Rate limit storm**.
