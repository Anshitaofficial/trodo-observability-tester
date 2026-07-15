# Buggy fixture: `billing-agent`

| Seeded pattern | Tool | Bug |
|---|---|---|
| Validation failure (`validation-failure`) | `create_refund` | No amount→cents coercion; unsafe null metadata access |

## Trodo setup

Map agent **`billing-agent`** → this repo, then bucket-hot seed **Validation failure**.
