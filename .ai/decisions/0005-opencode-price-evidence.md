# 0005 — OpenCode catalog as the price and limit source; the Pi overlay is a proposal

- **Status:** Accepted
- **Date:** 2026-12-07
- **Supersedes:** —
- **Superseded-by:** —

## Context

Until 2026-12-07 this repository read OpenCode prices from `models.dev` and treated the CLIProxyAPI `/v1/models` response as the route shape. Both are wrong for the questions the skill asks:

- `/v1/models` returns only `id`, `object`, `created`, `owned_by`. No price, no limit. Every `cliproxyapi/go/*` route therefore advertised the `openai-compatibility` block defaults, 272K context and 16.4K output, regardless of the model.
- `models.dev` is a third-party catalog, so a price quoted from it could not be traced to the vendor.
- Pi's `models.json` declared prices for `openai-codex` only.

OpenCode publishes the authoritative data at `GET https://opencode.ai/console/api/v1/models` (workspace key): per model `limit.context`, `limit.output`, `cost.text.input.price`, `cost.text.input.cache.read/write`, and `cost.multipliers`. Observed spend per UTC day is published at `GET https://opencode.ai/console/api/v2/usage/export?range=7d|30d|90d`.

## Decision

**D1 — the OpenCode Console catalog is the price and limit source for every `opencode/*`, `opencode-go/*` and `cliproxyapi/go/*` route.** A price or limit for those routes that cannot be traced to a row of that catalog is reported `UNKNOWN`, not quoted from `models.dev`, a vendor marketing page, or a gateway row.

**D2 — the derived Pi overlay is a proposal owned by this repository, and applying it is not.** `scripts/opencode-overlay.mjs` builds `references/opencode-api/<date>-models-overlay.json` from the dated snapshot, and `--check` plus `scripts/opencode-overlay.test.mjs` fail if any number stops tracing to a snapshot `cost` or `limit` row. Writing Pi's live `models.json`, and declaring per-model `max-context-length` in the gateway block, stay in the gateway stack and store domains per `0001`. The work unit is raised as `odd/tasks/cliproxyapi-opencode-price-overlay-20261207.md`.

**D3 — a free model is decided by its cost row, never by its id.** `hy4-flash` and both `muse-spark-*-contributor` routes are paid; only `beam-contributor`, `iceman-contributor-free` and `subq-savant-1.4-free` are $0 in the 2026-12-06 Go snapshot.

**D4 — remaining allowance inside the 5-hour window stays `UNKNOWN`.** No endpoint publishes it: `range=5h` and `range=1d` return 400, `/console/api/v1/budgets` and `/console/api/v1/usage` return 404, and budgets are monthly and UI-only. Only per-UTC-day spend is machine-readable. A dollar ceiling is never converted into a token quota.

**D5 — a dated snapshot is evidence, not a live feed.** The catalog changed from 37 to 36 Go models within one day and its response wrapper varied between calls. Consumers read the snapshot; a live count is never reported as stable across dates.

## Consequences

- Every price in a report now names a catalog row and an access date; a missing row is `UNKNOWN` with its reason.
- The gateway defect (272K/16.4K on every `go/*` route, no price) is recorded here and fixed by the stack, not by this repository.
- The overlay can be regenerated at any time without network access beyond the snapshot, and cannot drift silently.
- Evidence for the two closed verification items lives in `references/opencode-api/2026-12-07-probes.md`.
