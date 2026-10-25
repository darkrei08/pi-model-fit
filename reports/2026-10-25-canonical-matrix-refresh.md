# Canonical matrix refresh (2026-10-25)

## Result

The fresh preflight matrix was verified and applied through the runtime refresh extension. The live HA file already matched it, so the apply was a no-op for routes. No credentials, aliases, role files, or live HA state were committed.

## Matrix

| Group | Primary | Failover order |
|---|---|---|
| development | `cliproxyapi/claude-sonnet-4-6:off` | `gpt-6-luna:high`, `gpt-6-sol:medium`, `gpt-6-astra:medium` |
| scout | `cliproxyapi/gemini-3.8-flash-high:medium` | `gpt-6-luna:medium` |
| fast | `cliproxyapi/claude-sonnet-4-6:off` | `gemini-3.8-flash-high:medium` |
| research | `cliproxyapi/gpt-5.6-luna:xhigh` | `gpt-6-luna:xhigh`, `gemini-3.8-flash-high:high` |
| summary | `cliproxyapi/gemini-3.5-flash-lite:low` | `gemini-3.1-flash-lite:low` |
| testing | `cliproxyapi/gpt-5.6-luna:high` | `gpt-6-luna:high`, `gemini-3.8-flash-high:high` |
| reviewer | `cliproxyapi/claude-opus-4-6-thinking:off` | `gpt-6-luna:high`, `gemini-3.8-flash-high:high` |

All entries were `reachable`; all groups were `ready`. Entitlement, inference, and quota remain separate UNKNOWN/NOT RUN evidence states.

## Verification

- pi-model-fit isolated runtime tests: PASS 3/3.
- dotenv `check-config.sh`: PASS.
- dotenv focused preflight/HA/role-group tests: PASS 24/24.
- Live apply command: exit 0.
- Live HA routes: unchanged before/after across all seven groups.
- Lock cleanup: PASS; no `.lock` remained.

Versioned dotenv configuration already matched the matrix; no routing edit was needed there.
