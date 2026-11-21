# Subscription Quota and Proxy Usage Tools Research (2026-10-26)

## Executive summary

**CPA Usage Keeper is the strongest immediate fit** for the requested dark analytics dashboard. It is an unofficial, independently deployed companion to CLIProxyAPI (CPA), already supports Docker Compose, persists SQLite history, exposes usage/cost/request analytics, credential health and quota views, and ships dark overview, credentials, and quota-history screens that closely match the requested cards/charts/filters/tables layout.

No single alternative cleanly combines all three evidence domains:

1. **Subscription quota telemetry**: provider reset windows, remaining percentage, plan/tier, credential health.
2. **Proxy token/cost telemetry**: requests, tokens, cache, latency, failures, estimated cost and API-key/model/provider breakdowns.
3. **Static plan-limit catalogs**: documented plan prices, published windows, limits and source-linked changes.

Recommended direction: reuse or extend Keeper for CPA-native telemetry, add an explicit adapter boundary for provider-specific subscription quota collectors, and keep static plan facts separate from observed telemetry. Use LiteLLM only when the requirement is API/proxy spend governance, not consumer subscription-window usage.

## Scope, method, and access

- **Access date**: 2026-10-26 UTC.
- **Repository guidance read first**: `SKILL.md`, `README.md`, `references/research-toolchain.md`, `references/subscription-gateway-evidence.md`, recent dated reports, and the local telemetry/history scripts.
- **Local evidence inspected**: `scripts/benchmark.mjs`, `scripts/history.mjs`, `scripts/report.mjs`, `scripts/sources.mjs`, and the local Docker/Compose state.
- **Research routing**: HTTP/curl for raw GitHub and official documentation; Firecrawl for bounded page extraction; web search for discovery; codegraph for local call/symbol context; image inspection for Keeper screenshots.
- **Excluded tools**: Crawl4AI, Lightpanda, BrowserOS, and Chromium/Playwright were not needed. The sources were public and readable through HTTP/Firecrawl; no authenticated or interactive browser workflow was authorized.
- **Local Compose verification**: `docker compose version` returned `Docker Compose version 2.26.1-4`. `docker compose ls` showed `cliproxy-stack` running with CPA and Keeper, and `data-research-stack` running with 10 research services. No runtime configuration, credentials, HA state, or existing source files were changed.

## Evidence model

| Evidence state | Meaning | Use in a decision |
|---|---|---|
| Documented | Stated by the project or official documentation | Feature/architecture evidence only |
| Source-verified | Confirmed in repository code, Compose, or a local read-only inspection | Strong implementation evidence |
| Observed | Seen in a local running stack or inspected screenshot | Current deployment/UI evidence |
| Unofficial/private | Depends on provider web/private endpoints, reverse-engineered behavior, or community code | Must show freshness and uncertainty |
| Unknown | Not exposed or not verified | Never present as zero, free, healthy, or entitled |

## Target decomposition

| Domain | What can be measured | Typical source | Main risk |
|---|---|---|---|
| Subscription quota telemetry | Remaining %, used %, reset timestamps, windows, plan/tier, credential status | Provider subscription endpoints, CPA `api-call`, credential files | Often private/undocumented; provider-specific; account attribution can be ambiguous |
| Proxy token/cost telemetry | Request count, success/failure, input/output/reasoning/cache tokens, latency/TTFT, estimated cost, model/API-key/provider split | CPA usage queue/statistics, LiteLLM spend logs, local request events | Cost is estimated unless pricing and billing boundary are authoritative; queue consumption can lose data if not persisted |
| Static plan-limit catalog | Plan prices, documented windows, published limits, changes over time, source quotes | Official help/pricing pages and versioned snapshots | A catalog does not prove current account entitlement or live remaining quota |

## Official CLIProxyAPI evidence

### User API and billing

The current CLIProxyAPIHome User API is separate from the Management API and uses a user bearer token, not the management secret. The official documentation defines:

- `GET /user/models`: public cluster catalog.
- `GET /user/models/accessible`: the authenticated user's accessible models, pricing and observed availability.
- `GET /user/billing/overview`: current balance, today/month spend and top models.
- `GET /user/billing/charges`: paginated per-charge records with provider, model, token counts, amount, balance-after and request ID.
- JWT bearer authentication, optional TOTP/passkeys, password/session invalidation, and user-scoped responses.

This is useful **proxy billing/cost telemetry**, but it is not the same as a consumer subscription quota. The documentation explicitly separates cluster capability from user access and says accessible models are tied to the caller's keys and commercial terms.

### Management API and usage telemetry

The official Management API documents:

- `GET /usage-queue?count=N` for per-request records containing timestamp, latency, source, `auth_index`, token categories, failure state, provider, model, endpoint, auth type, API key and request ID.
- `GET/PUT/PATCH /usage-statistics-enabled` to inspect or toggle publishing.
- A Redis-compatible usage queue on the same port; reads remove records from the queue.
- `GET /api-key-usage` for recent in-memory request buckets by provider/API key.
- Quota routing controls such as `quota-exceeded/switch-project`, `quota-exceeded/switch-preview-model`, and `POST /reset-quota` for a credential's runtime cooldown state.
- Credential/config/auth-file management, logs, request logs, provider key collections, OAuth URLs, and a plugin API.

The checked Management API reference still shows `/v0/management` request examples, while the User API documentation says the v8 upgrade uses `/v8/management`. Treat the exact base path as version/deployment-specific and discover it from the running CPA build before integration.

Security implication: Management API access is high privilege. The docs show configuration and credential-management routes, including API-key collections and auth-file operations. A dashboard should use a dedicated read-only or narrowly scoped integration boundary where possible, avoid exposing raw values, and keep management credentials server-side. The usage queue is destructive to read unless it is consumed into durable storage immediately.

### Subscription quota gap

CLIProxyAPI itself is a gateway and management surface; it does not expose one universal, provider-neutral subscription-quota schema. Community quota tools use `POST /v0/management/api-call` to proxy each provider's own usage endpoint, for example Anthropic `/api/oauth/usage` and Google Code Assist quota calls. These are **unofficial/private provider endpoints** and may change, reject a credential, or violate provider terms. The dashboard must expose source, last-observed time, stale/error state, and confidence per quota field.

## CPA Usage Keeper assessment

### Capabilities

CPA Usage Keeper is an unofficial CPA companion, not the upstream CPA project. Its README and source tree document:

- SQLite persistence with scheduled backups.
- Usage/cost analysis by model, API key and provider.
- Request detail/export, success rate, TTFT and total latency.
- Credential health, quota refresh, priority editing and Codex quota history.
- Read-only scoped views for an individual CPA API key.
- Realtime diagnostics, overview cards, request events, credentials/quota tables, and history views.
- CPA plugin embedding in CPAMC.
- API routes for health, usage, credentials, quota inspection/cache/history, health/errors and settings.

The repository code verifies a provider registry for `antigravity`, `codex`, `gemini-cli`, `claude`, `kimi`, and `xai`. Subscription normalization is explicitly implemented for `antigravity`, `claude`, and `codex`; other providers may have quota/balance handlers without a normalized plan record. This distinction matters: provider coverage is not uniform across quota, subscription-plan, and cost telemetry.

### Compose and security model

The official deployment instructions recommend Docker Compose in two modes:

- Full CPA + Keeper stack.
- Keeper-only stack connected to an existing CPA.

The full example uses `ghcr.io/willxup/cpa-usage-keeper:latest`, a separate CPA service, a bridge network, a persistent Keeper `/data` volume, `CPA_BASE_URL`, `CPA_MANAGEMENT_KEY`, and `LOGIN_PASSWORD`. The README states Linux `amd64` and `arm64` support and requires CPA usage statistics to be enabled.

Authentication is enabled by default. The project documents password login, optional OIDC administrator login, session TTL, proxy trust configuration, TLS options, and a warning that SQLite and unencrypted backups contain original credential-related data. Raw upstream quota-response caching is disabled by default because responses may contain account data. The management key remains the primary integration secret and must not reach the browser.

### UI plausibility

Keeper already satisfies the requested visual direction. The inspected dark screenshots show:

- Large metric cards with colored accents, sparklines and success/failure summaries.
- Range and API-key filters in a compact toolbar.
- Recent activity heatmaps and request-health timelines.
- Credentials tables with provider tabs, enabled-only toggles, quota/health modes, refresh actions and priority badges.
- Quota-history drawers with current-cycle charts, remaining percentage, per-window usage, cost-per-percent and historical records.

Therefore, matching Keeper is not a speculative UI exercise: the reference implementation already exists and is running in the local Compose stack. A new dashboard would mainly need a new data model/collector boundary, not a new visual language.

## Alternatives and relevant quota tools

| Candidate | Telemetry domain | Provider coverage | Docker/Compose | Credential/security model | API/extensibility | UI fit vs Keeper | Assessment |
|---|---|---|---|---|---|---|---|
| **CPA Usage Keeper** | Subscription quota + proxy tokens/cost + health/history | CPA identities; source-verified handlers for Antigravity, Codex, Gemini CLI, Claude, Kimi, xAI; normalized subscription plans for Antigravity/Claude/Codex | **Yes**, full and Keeper-only Compose | CPA management key server-side; Keeper login default; OIDC; SQLite contains sensitive data; raw quota responses opt-in | REST routes, plugin embedding, health/quota/history APIs | **Exact target**: dark cards, charts, filters, credential/quota tables, health/history | **Shortlist #1** |
| **CLIProxyAPI official APIs** | Proxy token/cost, billing, queue, routing/quota cooldown state | Broad gateway/provider surface; quota schema is not universal | CPA itself has official Docker/Compose examples | Management key is high privilege; User API uses scoped JWT; credential routes require care | Management/User APIs, Redis queue, plugins | No dashboard by itself; Keeper is the UI layer | Required upstream integration |
| **`pi-cliproxyapi-quota`** | Subscription quota only | Claude, Antigravity/Gemini Code Assist, Kimi, Devin verified; Codex and xAI/Grok best-effort/unverified | No; Pi extension | Reads local Management key from env/config/GUI; no secrets stored by package; calls local proxy and provider endpoints | Pi commands `/quota`, footer and shortcut; provider parsers | No web dashboard/history; useful collector/reference | Good CPA quota adapter, not a dashboard |
| **`cliproxy-usage`** | Subscription quota and DeepSeek balance | Claude, Codex, DeepSeek, Grok, Kimi Code | No; Pi extension | Management password stored mode `0600`; no quota cache on disk; session-only cache; provider calls via CPA | Widget, TUI, setup/status/settings commands | No web dashboard; excellent stale/error semantics | Useful UX/data-state reference |
| **How Much AI** | Subscription quota/reset telemetry | Claude and ChatGPT/Codex | **No Compose documented**; Node.js 22.18+ local app | Encrypted vault; local file, Convex or Redis/KV; credentials never returned to browser; HTTPS/auth required remotely | Next.js/API, webhook/Telegram/Web Push alerts; single-tenant | Dashboard, but narrower and not CPA-aware | Good provider monitor, not CPA replacement |
| **Runway AI Usage Tracker** | Subscription quota + token/cost/events/history/forecast | README says 15 providers including Claude, Gemini, Copilot, ChatGPT/Codex, OpenRouter, DeepSeek, Kimi, xAI and Antigravity | **Yes**; server + sidecar Compose architecture | `DB_ENCRYPTION_KEY`, admin key/session auth, HMAC sidecar ingest, HttpOnly cookie; sidecar required for local cookies/files | `/api/v1`, HMAC-signed fleet ingest, webhooks, sidecars | Strong dark dashboard, history, forecast, credentials, data health and fleet views | **Shortlist #2** for provider breadth; lacks CPA-specific adapter |
| **Quota Tracker** | Subscription quota + local conversation history | Claude, Copilot, Codex, Gemini | No; Linux installer/systemd or NixOS | Local-first, no telemetry, uses existing local CLI credentials; local SQLite history | Local service/UI, migrations and backfill | Simpler overview; less Keeper-like | Lightweight local alternative |
| **LimitWatch / `ai-limit-tracker`** | Static plan-limit catalog + manual observed receipts | OpenAI/ChatGPT, Anthropic/Claude, Google/Gemini, xAI/Grok, Perplexity, Cursor, Copilot, Replit | No backend; static Cloudflare Pages site | Source-linked snapshots; no live credential vault; manual usage check-ins | Git/JSON snapshots, HTTP/browser source watchers, RSS/news discovery | Static catalog/changelog, not operational dashboard | **Shortlist #3** for static plan facts |
| **LiteLLM Proxy** | Proxy token/cost, budgets, spend logs, Prometheus metrics | 100+ LLMs/model-cost map; API/provider-oriented | **Yes**, Compose with PostgreSQL; Redis/Prometheus available | `LITELLM_MASTER_KEY` is root/admin; `LITELLM_SALT_KEY` encrypts stored provider keys; DB required for spend/budgets/UI | Admin UI, `/spend/*`, virtual keys, callbacks, Prometheus, Terraform provider | Good admin/spend UI, not Keeper's subscription-quota UX | **Shortlist #4** as spend subsystem only |
| **“AI-Limits-Tracker” exact name** | Unresolved | Unresolved | Unverified | Unverified | Unverified | Unverified | Treat as a naming lead; closest verified repository is LimitWatch |

### How Much AI

How Much AI explicitly states that it is unofficial and not affiliated with Anthropic or OpenAI. It currently tracks Claude and ChatGPT/Codex, auto-refreshes usage, and supports reset/high-usage alerts. The official self-hosting guide describes encrypted file, Convex and Redis/KV storage, password/session secrets and encrypted provider credentials. The documented quick start is Node/npm, not Docker Compose. It is a good subscription-quota monitor but does not consume CPA usage queues or provide CPA credential/quota views.

### Runway

Runway is the strongest non-CPA candidate for provider breadth and a modern analytics surface. It documents event-sourced SQLite history, 15-minute polling, forecasts, time-range filters, provider details, activity/events/cost tabs, credentials, data health, HMAC sidecar ingestion, webhooks, audit log and Docker. Its important limitation is architectural: Docker runs the server, while cookie/local-file collectors need sidecars on monitored workstations. There is no documented CPA Management API adapter in the reviewed README, so it is not a drop-in Keeper replacement.

### LimitWatch

LimitWatch is valuable precisely because it does **not** pretend static plan facts are live account quota. It states that Claude/ChatGPT consumer caps are not exposed by an API and relies on manual in-product percentage readings paired with locally measured burn. It stores dated, source-linked snapshots and events and renders a static site. This is the correct pattern for a third evidence layer, not a replacement for live telemetry.

### LiteLLM

LiteLLM is a proxy/spend-control system. Official docs say the Docker quick start uses PostgreSQL to store models, keys and spend logs; spend logs include keys/users/teams, model, API base, spend, token categories and metadata. Virtual keys carry budgets and model access, and Prometheus/callback integrations extend observability. Without a database, spend tracking, virtual keys and budget enforcement are unavailable. LiteLLM does not solve private consumer subscription windows such as Claude/Codex plan resets.

## Local repository fit

The current `pi-model-fit` repository is evidence/report tooling, not a dashboard runtime:

- `scripts/benchmark.mjs` deliberately marks inference and quota as `UNKNOWN`/`NOT RUN` unless separately verified.
- `scripts/history.mjs` compares dated route reports; it does not store raw request or quota events.
- `scripts/report.mjs` reports CLIProxyAPI catalog shape and route evidence, but explicitly does not infer entitlement, billing boundary, or quota from catalog visibility.
- `references/subscription-gateway-evidence.md` already defines the required evidence states and the CLIProxyAPI checklist.
- `references/research-toolchain.md` defines the HTTP → crawler → browser routing hierarchy and source labeling.

A dashboard would therefore be a separate runtime surface or companion project/work unit. The smallest coherent integration is an adapter that persists CPA usage-queue records and provider quota observations into a local store, while leaving model-fit reports as the static evidence/report layer.

## Shortlist and decision guidance

1. **CPA Usage Keeper, reuse/extend**
   - Best match for the stated UI and current CPA Compose deployment.
   - Avoid duplicating its dashboard unless a concrete missing requirement exists.
   - Extend via documented API/source boundaries and preserve the distinction between usage, quota, health and static plan facts.

2. **Runway, borrow collector/data-model ideas or evaluate as a separate product**
   - Best provider diversity and strongest forecast/fleet/data-health features among alternatives reviewed.
   - Requires a CPA adapter and sidecar strategy before it can replace Keeper for this stack.
   - License and operational model should be checked before code reuse.

3. **LimitWatch, static catalog companion**
   - Best source-provenance pattern for plan limits and historical changes.
   - Keep it separate from live account telemetry; never convert static limits into current remaining quota.

4. **LiteLLM, optional spend-governance subsystem**
   - Use if the goal expands to API-key budgets, teams, virtual keys, Prometheus and provider spend.
   - Do not select it as a subscription quota monitor.

5. **Pi quota extensions, collector/reference only**
   - `pi-cliproxyapi-quota` and `cliproxy-usage` provide useful provider adapters and stale/unknown UX semantics.
   - Their private endpoint usage must remain explicitly labeled unofficial and best-effort.

## Open decisions

1. **Reuse vs new UI**: extend CPA Usage Keeper or build a separate companion dashboard. The existing Keeper UI already meets the visual requirement.
2. **Telemetry boundary**: whether the new system owns only CPA ingestion, or also provider-specific subscription collectors for accounts outside CPA.
3. **Management access**: whether a read-only CPA integration credential/API scope can be introduced; avoid giving a browser-facing service unrestricted Management API access.
4. **Private endpoints and terms**: which provider quota endpoints are permitted, how often to poll, and how to label unsupported/unverified providers.
5. **Provider priority**: start with Claude/Codex/Antigravity, or require Kimi/xAI/Gemini CLI and non-CPA providers from the first release.
6. **Data retention**: hot request events, aggregate history, raw upstream quota responses, SQLite backups, and deletion/compaction policy.
7. **Account identity**: how to prevent mixing multiple subscription accounts when local transcripts or rotating OAuth credentials do not carry reliable account identity.
8. **Plan catalog ownership**: maintain a source-linked static catalog in the dashboard, ingest LimitWatch-style snapshots, or link out to a separate catalog.
9. **Cost semantics**: show CPA estimated cost, provider billing, LiteLLM spend, and subscription-equivalent value as separate fields; never present them as interchangeable.
10. **Security posture**: local-only default, reverse proxy/TLS, OIDC, secret rotation, encrypted storage, raw-response opt-in, audit log and export redaction.
11. **Licensing and reuse**: confirm compatibility before copying UI/components or collectors from CPA Keeper, Runway, LiteLLM or other projects.

## Sources

All public sources below were accessed on 2026-10-26 UTC.

### Official CLIProxyAPI

- https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md
- https://github.com/router-for-me/CLIProxyAPIDocs/blob/main/docs/en/management/api.md
- https://github.com/router-for-me/CLIProxyAPIHome
- https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docker-compose.sqlite.yml

### CPA Usage Keeper

- https://github.com/Willxup/cpa-usage-keeper
- https://raw.githubusercontent.com/Willxup/cpa-usage-keeper/main/README.md
- https://raw.githubusercontent.com/Willxup/cpa-usage-keeper/main/deploy/docker-compose.full.example.yml
- https://github.com/Willxup/cpa-usage-keeper/tree/main/internal/quota
- https://github.com/Willxup/cpa-usage-keeper/tree/main/web/src/components/usage
- https://raw.githubusercontent.com/Willxup/cpa-usage-keeper/main/assets/screenshots/overview-dark.png
- https://raw.githubusercontent.com/Willxup/cpa-usage-keeper/main/assets/screenshots/credentials-dark.png
- https://raw.githubusercontent.com/Willxup/cpa-usage-keeper/main/assets/screenshots/quota-history-dark.png

### CLIProxyAPI quota tools

- https://github.com/songhuiming2007-coder/pi-cliproxyapi-quota
- https://raw.githubusercontent.com/songhuiming2007-coder/pi-cliproxyapi-quota/main/README.md
- https://github.com/Zigerry/cliproxy-usage
- https://raw.githubusercontent.com/Zigerry/cliproxy-usage/main/README.md
- https://pi.dev/packages/pi-cliproxyapi-quota

### Subscription monitors and catalogs

- https://github.com/SeraphKc/how-much-ai
- https://github.com/SeraphKc/how-much-ai/blob/main/docs/SELF_HOSTING.md
- https://github.com/s3ntin3l8/runway-ai-usage-tracker
- https://github.com/Thomas97460/quota-tracker
- https://github.com/btsouth/limitwatch
- https://github.com/TiantianFlow/ai-limits

### LiteLLM

- https://docs.litellm.ai/docs/proxy/docker_quick_start
- https://docs.litellm.ai/docs/proxy/cost_tracking
- https://docs.litellm.ai/docs/proxy/users
- https://docs.litellm.ai/docs/proxy/prometheus
- https://docs.litellm.ai/docs/observability/callbacks
- https://docs.litellm.ai/docs/proxy/deploy
- https://github.com/BerriAI/litellm

### Local repository evidence

- `SKILL.md`
- `README.md`
- `references/research-toolchain.md`
- `references/subscription-gateway-evidence.md`
- `scripts/benchmark.mjs`
- `scripts/history.mjs`
- `scripts/report.mjs`
- `scripts/sources.mjs`
