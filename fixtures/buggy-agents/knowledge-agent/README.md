# Buggy fixture: `knowledge-agent`

Intentional defects for Trodo RLM-2 codebase search (silent_empty).

| Seeded pattern | Tool | Bug |
|---|---|---|
| Silent empty (`silent-empty`) | `search_kb` | Discards real KB hits + unsafe nested `.title` access; always returns empty summary |

## Files

- `tools/search_kb.ts` — primary defect (function name = telemetry tool name)

## Trodo setup

1. Link repo `Anshitaofficial/trodo-observability-tester` for team 23
2. Develop → Agents → add **`knowledge-agent`**
3. GitHub Integrations → Agents → map **`knowledge-agent`** → this repo
4. Bucket-hot seed **Silent empty**
