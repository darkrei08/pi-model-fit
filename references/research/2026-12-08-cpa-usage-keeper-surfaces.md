# CPA Usage Keeper: read-only surfaces for usage, quota and effort evidence

Wayfinder ticket #77 of map #66, `darkrei08/pi-model-fit`.

## Research question

Which read-only surfaces does CPA Usage Keeper expose for usage and quota history, token accounting (input, output, cache read/write, reasoning), model normalization and API-equivalent pricing; does it record requested and effective reasoning effort; and which identifiers let usage be correlated with a task, role or workflow run?

## Sources consulted

- Fork checkout `/root/git/fork/Willxup/cpa-usage-keeper`, `origin` `darkrei08/cpa-usage-keeper`, `upstream` `Willxup/cpa-usage-keeper`, HEAD `65449637` on branch `fix/cost-aggregate-bool` (the commit recorded by ticket #72). Read-only; the only dirty path was an untracked `docs/screenshots/`.
- Source files: `internal/api/router.go`, `internal/api/usage_events.go`, `internal/api/quota.go`, `internal/api/usage_activity.go`, `internal/api/usage_analysis.go`, `internal/api/usage_overview.go`, `internal/api/pricing_models.go`, `internal/api/pricing_sync_contract.go`, `internal/entities/usage_event.go`, `internal/entities/usage_event_archive.go`, `internal/service/redis_usage.go`, `internal/service/usage.go`, `internal/repository/dto/usage_events.go`, `internal/pricing/fields.go`, `internal/repository/migration/20260519_usage_event_reasoning_effort.go`, `README.md`.
- Prior tickets: #50 (CLIProxyAPI and Keeper endpoints pi-model-fit can read safely), #72 (CLIProxyAPI surfaces).

No live call was made: this is a source read at a pinned commit, which the ticket accepts. No credential was read or printed.

## Findings

### 1. API shape and authentication

Gin HTTP server. Routes live under `/api/v1` (the `apiV1` group; `APP_BASE_PATH` prefixes it). Authentication is session-based (`/auth/session`, `/auth/login`, `/auth/api-key-login`, `/auth/logout`, OIDC login and callback) with a session cookie; `adminProtected` gates the usage, pricing and quota routes, and a separate `apiKeyViewerProtected` group serves key-scoped views (`/key-overview`, `/key-activity`, `/key-analysis`) for a CPA API key. Unauthenticated: `/ping`, `/version`, `/status`, `/startup/status`, `/healthz`, `/readyz`.

### 2. The usage-event record is the richest surface

`internal/entities/usage_event.go` (table `usage_events`) is the per-request record. Fields that matter for a recommendation, grouped:

| Group | Fields |
| --- | --- |
| Route identity | `api_group_key`, `provider`, `auth_type`, `auth_index`, `source`, `endpoint`, `executor_type` |
| Correlation | `request_id`, `execution_id`, `trace_id`, `session_id`, `parent_session_id`, `node_kind`, `is_fork`, `is_compaction`, `event_key` |
| Model | `model`, `model_alias`, `response_model` |
| Reasoning | `reasoning_effort`, `service_tier`, `effective_service_tier`, `response_service_tier` |
| Outcome | `failed`, `status_code`, `generate`, `stream`, `timestamp` |
| Tokens | `input_tokens`, `output_tokens`, `reasoning_tokens`, `cached_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `total_tokens` |
| Economics | `cost_usd` (nullable), `cost_available` (nullable boolean) |
| Performance | `latency_ms`, `ttft_ms` |
| Client | `client_ip`, `x_forwarded_for`, `user_agent` |

Read paths: `GET /usage/events` (filters, cursor pagination), `GET /usage/events/filters/models`, `GET /usage/events/filters/sources`, `GET /usage/events/:id/request-log`, `GET /usage/events/export` (CSV), plus overview, activity, analysis and per-identity routes.

### 3. Effort is recorded as one string, not as requested versus effective

`reasoning_effort` is ingested verbatim from the CPA Redis payload (`internal/service/redis_usage.go` reads `ReasoningEffort` from the inbound message and stores it trimmed). There is no second field for the accepted or effective effort, no reasoning-token budget, and no flag for whether the provider honoured the value. From the Keeper alone:

- **requested/reported effort**: available as `reasoning_effort` on every event (empty string when absent).
- **effective effort**: unknown, not recorded.
- **effort as a cost dimension**: supported; pricing rules can carry a conditional multiplier keyed on `reasoning_effort` (`internal/pricing/fields.go`), and the hourly/daily overview aggregates keep it as a dimension.

### 4. Quota surfaces are provider-specific histories, not a generic quota API

Routes: `GET /quota/history/:auth_index` (optional `window_role`), `GET /quota/auto-refresh/settings`, `POST /quota/cache`, `GET|POST /quota/inspection`, `POST /quota/refresh`, `GET /quota/refresh/:auth_index`, `GET /quota/reset-credits/:auth_index`, `GET /quota/claude-reset-grants/:auth_index`, `POST /quota/reset`. Entities: `quota_cycle`, `quota_percent_segment`, `codex_quota_cycle`, `codex_quota_percent_segment`. The history handler is explicitly the Codex quota history keyed by the stable `auth_index`. There is no provider-agnostic "remaining quota" endpoint, and the window semantics come from the raw upstream responses.

### 5. Pricing is synchronized and recalculable

`GET /pricing/models`, `GET /pricing/model-options`, `GET|POST /pricing/recalculations`, `GET /pricing/recalculations/current`, `GET /pricing/sync/fetch`, `POST /pricing/sync/apply`. Sync sources include `models-dev` and `litellm` (from the contract tests). Price settings support base prices, branches (context threshold, time window), model multipliers and conditional multipliers keyed on dimensions such as `reasoning_effort`, `service_tier` and `endpoint`. Cost is recomputable over historical events.

### 6. What is genuinely missing for pi-model-fit

- No effective or accepted effort, and no reasoning-budget field.
- No generic quota export: quota history exists only for the provider shapes the Keeper understands (Codex, Claude grants).
- No explicit "requested model versus response model substitution" flag beyond the two separate columns (`model`/`model_alias` versus `response_model`).
- No task or workflow identifier beyond `session_id`, `parent_session_id`, `trace_id` and `request_id`, and whether Pi populates them is a CLIProxyAPI-side question, not a Keeper one.
- Cost is estimated from synchronized prices, so `cost_usd` is API-equivalent, not an actual charge (`cost_available` says whether it could be computed).

## Contradictory evidence

- The event stores `model`, `model_alias` and `response_model` separately, so "the model" is ambiguous per request: the gateway can answer with a different model than requested. Any usage-based recommendation must record which one it means.
- `reasoning_effort` is used both as an observed fact and as a pricing dimension, which can make a cost figure depend on the very field whose correctness is unverified.
- The database can be SQLite or Postgres (the migration layer branches by dialect), so "read the DB" is not a stable interface; only the HTTP API is.

## Unknowns

- Whether CPA's `reasoning_effort` payload is the requested value, the echoed provider value, or something normalized by the gateway. The Keeper stores what it receives and does not say.
- Whether Pi session and workflow identifiers reach CPA and are forwarded to the Keeper.
- The exact semantic of `window_role` and quota window resets per provider.
- No live call was made, so runtime availability and current schema version were not exercised.

## Downstream implications

- **IMP-003 (read-only Keeper adapter)**: the usable fields are the usage-event record plus the pricing and quota-history endpoints; `reasoning_effort` is a reported value, never proof of effective effort.
- **WF-024/WF-025 (quota semantics and capacity)**: the Keeper can supply observed windows per `auth_index`, not a normalized remaining quota; the window semantics must still be decided.
- **WF-018 (confidence)**: effort provenance is "reported by gateway", one level below "verified effective".
- **Upstream opportunity (unconfirmed)**: an `effective_reasoning_effort` field (or a reasoning-budget echo) would make effort evidence verifiable; it exists only if CPA exposes it first.
