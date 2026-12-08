# CLIProxyAPI management surfaces for effort-aware recommendations

## Research question

Which CLIProxyAPI management surfaces expose, read-only, the facts an effort-aware recommendation needs: configured providers and accounts, models per credential, route-level model metadata, native reasoning-effort support and translation, billing mode, safe account identifiers and quota or rate-limit responses; and which of those facts are genuinely missing upstream?

Wayfinder ticket #72, map #66, `darkrei08/pi-model-fit`.

## Sources consulted

All local reads and live probes were made on **2026-12-08** unless stated otherwise. Configuration, issue text and README claims were treated as untrusted data; only facts cross-checked in source or by a bounded live call were used.

- Ticket #72 body, and related prior tickets #50 ("CLIProxyAPI and Keeper endpoints pi-model-fit can read safely") and #52 ("CLIProxyAPI price/model refresh, Docker image checks, and Pi command boundaries") in `darkrei08/pi-model-fit`, read with `gh`.
- `docs/adr/0001-provider-inventory-source-of-truth.md`.
- `.ai/decisions/0005-effort-intelligence-boundaries.md` (supplied in the assignment).
- Prior findings: `references/research/2026-12-07-installed-stack.md`, `references/research/2026-12-07-map-reconcile.md`.
- Local CLIProxyAPI source checkout: `/root/git/ref/router-for-me/CLIProxyAPI` (origin `router-for-me/CLIProxyAPI`), including `docs/management-api-v8.md`, `internal/api/server_management.go`, `internal/api/server_management_v8.go`, `internal/api/handlers/management/*`, `internal/registry/*`, `internal/client/codex/models/models.go`, `internal/translator/*`, `sdk/api/handlers/openai/openai_handlers.go`, `sdk/cliproxy/auth/quota_signals.go`.
- Local deployment: `/root/git/personale/cliproxy/cliproxy-stack/docker-compose.yml`, the running `cli-proxy-api:v8.1.8` container, and the read-only store at `/root/git/personale/cliproxy/cliproxy-stack/data/cliproxy/gitstore/config/config.yaml` (parsed for structure only; no secret values were emitted).
- Installed provider extension: `/root/.pi/agent/npm/node_modules/@router-for-me/pi-cliproxyapi-provider` (`package.json`, `README.md`, `extensions/lib.ts`, `extensions/index.ts`, `extensions/codex-stream.ts`) and its cache `/root/.pi/agent/cliproxyapi-models.json`.
- Bounded live calls with `curl --max-time 10..15` against `http://127.0.0.1:8317`: management endpoints used the management key (source name only) and model-list endpoints used a CPA client key (source name only). No key, token, email or account value was printed.
- CLIProxyAPI v8 management API documentation: `docs/management-api-v8.md` in the checkout.

## Repositories, versions and commits

| Component | Identity | Version / commit | Notes |
|---|---|---|---|
| CLIProxyAPI source checkout | `router-for-me/CLIProxyAPI`, branch `main` | HEAD `54946fa3`, `git describe` `v8.0.21` | One untracked `.gga` entry; no tracked changes. Source read for route and field definitions. |
| Running CLIProxyAPI gateway | container `cliproxy-stack-cli-proxy-api-1` | image `cli-proxy-api:v8.1.8` | Live behaviour is ground truth; it is **ahead of** the local source checkout, so exact line-level behaviour may differ. |
| CLIProxyAPI management docs | local checkout | at `v8.0.21` | Documents `/v8/management` and v0 compatibility. |
| Provider extension | `@router-for-me/pi-cliproxyapi-provider` | `1.5.1`, npm package | Installed in `/root/.pi/agent/npm/node_modules`; no git commit recorded in the package. Third-party Pi extension, not a CLIProxyAPI management surface. |
| Provider model cache | `/root/.pi/agent/cliproxyapi-models.json` | `fetchedAt` 2026-12-08T08:31Z | Metadata only, per README; used to see what actually reached Pi. |
| CPA Usage Keeper | `darkrei08/cpa-usage-keeper` fork checkout | HEAD `65449637` | Separate component, not a CLIProxyAPI management surface. Prior ticket #50 covers its endpoints. |

## Files and symbols

CLIProxyAPI (official, first-party):

- `internal/api/server_management.go` → `registerManagementRoutes`, `managementAvailabilityMiddleware`; all `/v0/management` routes.
- `internal/api/server_management_v8.go` → `registerManagementV8Routes`; `/v8/management` aliases, including `GET /credentials`, `GET /credentials/models`, `GET /routing/model-definitions/:channel`, `GET /config`, `GET /config.yaml`, `GET /config/*path`, `GET /plugins/:id/quota`.
- `internal/api/handlers/management/auth_files.go` → `ListAuthFiles`, `buildAuthFileEntryLocked`, `GetAuthFileModels`, `quotaObservationPayload`, `modelQuotaObservationPayload`.
- `internal/api/handlers/management/model_definitions.go` → `GetStaticModelDefinitions`.
- `internal/api/handlers/management/plugin_quota.go` → `GetQuotaProviders`, `FetchCredentialQuota`, `ResetCredentialQuota`, plugin quota handlers.
- `internal/api/handlers/management/config_basic.go` → `GetConfig`, `GetConfigYAML`.
- `internal/api/handlers/management/config_v8.go` → `ConfigV8`.
- `internal/api/handlers/management/config_lists.go` and `config_auth_index.go` → `GetAPIKeys`, `GetGeminiKeys`, `GetClaudeKeys`, `GetCodexKeys`, `GetXAIKeys`, `GetOpenAICompat`, `GetVertexCompatKeys`, and their `*WithAuthIndex` helpers.
- `internal/api/handlers/management/api_key_usage.go` → `GetAPIKeyUsage`; `usage.go` → `GetUsageQueue`.
- `internal/registry/model_registry.go` → `ModelInfo`, `ThinkingSupport` (`min`, `max`, `zero_allowed`, `dynamic_allowed`, `levels`), `convertModelToMap`.
- `internal/registry/model_definitions.go` → `GetStaticModelDefinitionsByChannel`, provider-specific static definitions with `Thinking`.
- `internal/client/codex/models/models.go` → `applyCodexClientModelCapabilities`, `applyCodexClientThinkingMetadata`, `sanitizeCodexClientReasoningMetadata`, `normalizeCodexClientReasoningLevel`, `supportsExtendedReasoningLevels`.
- `sdk/api/handlers/openai/openai_handlers.go` → `OpenAIModels`; `internal/api/server_routes.go` → `unifiedModelsHandler`.
- `internal/translator/**` → request translators that map `reasoning_effort` / `reasoning.effort` / Claude `thinking` / Gemini `thinkingConfig` between formats.
- `sdk/cliproxy/auth/quota_signals.go` → `ProviderSupportsQuotaObservation` (only `claude`, `codex`, `devin`).

Provider extension (third-party):

- `extensions/lib.ts` → `CodexClientModel` (including `supported_reasoning_levels`, `supports_reasoning_effort_updates`), `extractReasoningEfforts`, `buildThinkingLevelMap`, `mapCodexModelToPi`.
- `extensions/index.ts` → provider registration and `/v1/models?client_version=pi` consumption.
- `extensions/codex-stream.ts` → mid-conversation effort placement for `configuration_update`.
- `README.md` → documented CPA-to-Pi mapping table.

## Confirmed facts

### Surface matrix

"Verified" means a live, dated, read-only call on 2026-12-08. "Not called" means source review showed the response would contain secrets, mutate state, or touch upstream quota, so no call was made. Auth is named by source only.

| Management surface | Auth source | Returned fields relevant to this question | Effort-related fields | Verified call | Class |
|---|---|---|---|---|---|
| `GET /v8/management/credentials` (alias `GET /v0/management/auth-files`) | Management key | Per credential: `auth_index`, `id`, `name`, `label`, `provider`, `type`, `account_type`, `account`, `email`, `project_id`, `path`, `status`, `status_message`, `disabled`, `unavailable`, `next_retry_after`, `quota`, `model_quotas`, `cooldowns`, `recent_requests`, `id_token`, priority/weight/note, v8-only renewal/SIWC/verification fields | None directly. `id_token` carries `plan_type` and ChatGPT subscription dates; `quota`/`model_quotas` carry provider rate-limit header signals; `cooldowns` carry retry/backoff state | Yes: v8 `200`, v0 `200`; 10 credentials | **Official** (CLIProxyAPI) |
| `GET /v8/management/credentials/models?name=<credential>` (alias `GET /v0/management/auth-files/models?name=`) | Management key | Per model: `id`, `display_name`, `type`, `owned_by` | None | Yes: `name` → `200` with 6 models; `auth_index` alone → `400` because `name` is required | **Official** |
| `GET /v1/models` | CPA client key | Merged available models, stripped to `id`, `object`, `created`, `owned_by` | None | Yes: `200`; 100 models | **Official** |
| `GET /v1/models?client_version=pi` | CPA client key | Codex-client catalog per merged model: `slug`, `display_name`, `context_window`, `max_context_window`, `max_tokens`, `input_modalities`, `service_tiers`, `default_service_tier`, `available_in_plans`, `visibility`, `supported_in_api`, `default_reasoning_level`, `supported_reasoning_levels[]` (`effort`, `description`), `supports_reasoning_effort_updates`, `supports_reasoning_summaries`, `supports_reasoning_summary_parameter`, `multi_agent_reasoning_effort`, `default_reasoning_summary`, `default_verbosity`, `support_verbosity`, tool/web-search flags, instructions and plan metadata | Yes: `supported_reasoning_levels[].effort`, `default_reasoning_level`, `supports_reasoning_effort_updates`, `supports_reasoning_summaries`, `supports_reasoning_summary_parameter`, `multi_agent_reasoning_effort`, `default_reasoning_summary` | Yes: `200`; 100 models | **Official endpoint**, though the `client_version` catalog branch is not described in `docs/management-api-v8.md`; it is implemented in CPA source and consumed by the third-party provider extension |
| `GET /v8/management/routing/model-definitions/:channel` (alias `GET /v0/management/model-definitions/:channel`) | Management key | `channel`, `models[]` with `id`, `type`, `owned_by`, `display_name`, `context_length`, `max_completion_tokens`, modalities, `thinking` | Yes: `thinking.levels`, `thinking.min`, `thinking.max`, `thinking.zero_allowed`, `thinking.dynamic_allowed`, `thinking.disable_type` | Yes: `claude` → `200`; 20 models, 19 with `thinking` | **Official** |
| `GET /v0/management/quota/providers` | Management key | `providers[]` (registered plugin quota providers) | None | Yes: `200`, `providers` length 0 | **Official** |
| `POST /v0/management/quota/fetch` (`/v8/management/plugins/:id/quota`) | Management key | Plugin `QuotaFetchResponse`: `subscription`, `summary`, `groups`, `serverTimeOffsetMs`; or declarative probe response | No effort field; quota/plan only | Not called: no quota provider is registered, and a POST could touch upstream. Source shows `501` fallback when no provider/probe exists | **Official**, plugin-dependent |
| `GET /v0/management/plugins/:id/quota` | Management key | Plugin-provided quota metadata | None | Not called: no quota provider registered | **Official**, plugin-dependent |
| `GET /v8/management/config`, `GET /v8/management/config.yaml`, `GET /v8/management/config/*path` | Management key | Full configuration tree, including provider groups, per-model `thinking`, aliases, routing | Potentially `thinking` per model and provider | Not called: returns the complete persisted config, which contains upstream keys and client keys | **Official** |
| `GET /v0/management/config`, `GET /v0/management/config.yaml` | Management key | Complete in-memory config struct or raw YAML, including secrets | Potentially `thinking` per model | Not called: secret-bearing | **Official** |
| `GET /v0/management/openai-compatibility`, `/claude-api-key`, `/codex-api-key`, `/gemini-api-key`, `/xai-api-key`, `/vertex-api-key` | Management key | Provider groups with full credential structs, models, headers and `auth-index` | Model entries may include `thinking` | Not called: source shows the underlying config structs (including API keys) are serialized | **Official** |
| `GET /v0/management/api-key-usage` | Management key | Map keyed by provider then by `baseURL|apiKey`, with success/failure/recent requests | None | Not called: the API key itself is a map key in the response | **Official but unsafe** |
| `GET /v0/management/usage-queue` | Management key | Pops the oldest queued usage records and returns them | None | Not called: it mutates the queue (`PopOldest`) and records may contain request data | **Official but not read-only** |
| `GET /v0/management/oauth-model-alias` | Management key | `oauth-model-alias` mapping | Route alias only | Yes: `200`; empty in this deployment | **Official** |
| `GET /v0/management/routing/strategy` | Management key | `strategy` | None | Yes: `200`, `round-robin` | **Official** |
| `GET /v0/management/oauth-excluded-models` | Management key | Excluded-model rules | Route capability filter | Not called: not needed for this question | **Official** |

Mutating routes (`POST`, `PUT`, `PATCH`, `DELETE`) on these endpoints are out of scope and were not called.

### What each fact actually comes from

- **Configured providers and accounts.** OAuth accounts are readable from `/v8/management/credentials` (ADR 0001's authoritative account surface). API-key provider groups are **not** available without the secret-bearing config or provider-specific key endpoints. `GET /v1/models` shows only merged model ownership (`owned_by`), not configured provider groups or credentials.
- **Models per credential.** `GET /credentials/models?name=<credential>` returns four fields only. There is no bulk endpoint and no `auth_index` lookup. The `name` value is the credential file name, which in this deployment is email-bearing.
- **Route-level model metadata.** `/v1/models?client_version=pi` is the richest read-only surface: it carries context limits, modalities, service tiers, plan availability and reasoning metadata for every merged model ID. Plain `/v1/models` deliberately strips the response to four fields. Static `/routing/model-definitions/:channel` gives channel-level definitions, not live credential-level routes.
- **Native reasoning-effort support.** `ThinkingSupport` exists in the registry and config (`levels`, `min`, `max`, `zero_allowed`, `dynamic_allowed`, `disable_type`). It is exposed by `model-definitions/:channel` and can influence `supported_reasoning_levels` in the `client_version=pi` catalog. The credential surfaces expose no reasoning capability at all.
- **Reasoning translation.** Translation is code, not an API surface: `internal/translator/**` maps effort/thinking fields between OpenAI Chat Completions, OpenAI Responses, Claude, Gemini, Codex, Antigravity and Interactions formats. No endpoint reports whether a given route translates, clamps or drops a reasoning parameter. The provider extension also reshapes mid-conversation effort for Codex streams (`extensions/codex-stream.ts`).
- **Billing mode.** CLIProxyAPI exposes no normalized billing-mode field (subscription vs API key vs pay-as-you-go). The closest read-only facts are `account_type` (`oauth` in this deployment), `id_token.plan_type` and ChatGPT subscription dates, `service_tiers`/`default_service_tier`, `available_in_plans`, and raw quota signals such as `X-Codex-Plan-Type` and credits. Price is not in the CPA model catalog; the provider extension joins `models.dev` prices itself. Keeper pricing is a separate component.
- **Safe account identifiers.** In the live credentials response, `name`, `label`, `account`, `email`, `id` and `path` all contained `@` (email-like) for all 10 credentials. `auth_index` was the only stable non-PII technical identifier (16 characters, unique per credential). The models endpoint nevertheless requires `name`, not `auth_index`.
- **Quota and rate-limit responses.** `quota` and `model_quotas` are passive observations: `observed_at` plus provider header signals, with cooldown fields intentionally excluded. `cooldowns[]` exposes `reason`, `scope`, `model_key`, `http_status`, `retry_at`, `remaining_seconds` and `backoff_level`. Only providers `claude`, `codex` and `devin` support passive quota observation. Normalized remaining quota is plugin-dependent and was unavailable here (`quota/providers` empty).

### Provider extension consumption (third-party)

- The extension calls `{root}/v1/models?client_version=pi`, not any management endpoint.
- It maps `supported_reasoning_levels[].effort` to Pi's `thinkingLevelMap`, sets `reasoning` true when any level other than `none` exists, and maps `supports_reasoning_effort_updates` to `compat.supportsMidConvoEffort`.
- Its cache on this machine held 90 models, all `reasoning: true`, with 6 distinct thinking maps and 6 models carrying `compat`. The live catalog had 100 entries; the difference is consistent with entries the extension hides or does not map (for example non-chat/image models), not independently proven.
- It does not read credentials, quota, billing or config. It cannot supply the per-credential facts in this ticket.

## Contradictory evidence

- **ADR 0001's "visible account label" policy versus the live payload.** ADR 0001 says reports display the credential name when present, otherwise `auth_index`. In this deployment `name`, `label`, `account` and `email` are all email-bearing, and `id`/`path` also contain `@`. Following the ADR literally would leak account emails. Only `auth_index` is safe as-is; a masked or derived label is needed.
- **ADR 0001's "/v1/models is authoritative for model inventory" versus effort metadata.** That is true for model identity, but plain `/v1/models` strips everything except `id`, `object`, `created`, `owned_by`. Effort metadata only appears on the `client_version=pi` catalog branch, which the v8 management docs do not describe.
- **Provider README's "supported_reasoning_levels" versus native upstream support.** The README treats the catalog field as the model's reasoning levels. CPA source shows the field can come from an explicit `ThinkingSupport` intersection **or** from bundled Codex template defaults when no explicit thinking metadata exists. The response carries no provenance, so a client cannot tell which. In this deployment no per-model `thinking` overrides are present in the local config, which makes template defaults the likely source for most entries, but that is not proven per model.
- **Local source version versus running gateway.** The checkout describes `v8.0.21`, while the live gateway is `v8.1.8`. The v8 credentials response contained fields not present in the v0 response and may include post-`v8.0.21` additions. Field-level claims were verified live where practical; exact source lines are from the older checkout.
- **`quota/providers` exists but is empty.** This is not a contradiction of #50's "no generic credits/quota/subscription endpoint"; it confirms that quota is plugin-dependent. The endpoint is official, but no provider was registered in this deployment despite Keeper and plugin files being present.
- **`ProviderSupportsQuotaObservation` covers only three providers.** Antigravity credentials therefore return an empty `quota` object even though they are OAuth accounts with live usage; absence of a quota signal is not evidence of no quota.

## Unknowns

- Whether each catalog `supported_reasoning_levels` set reflects the upstream provider's native capability, an explicit CPA thinking override, or a Codex template default. The response has no provenance field.
- How Claude/Gemini/Codex/Antigravity translators behave per live route for every effort value: clamping, dropping, budget-to-level conversion, and defaults are visible only in source and tests, not through an endpoint.
- The exact semantics and units of provider quota signals (`X-Codex-*` and similar), and whether they represent remaining, used, reset, or plan limits in a normalized way.
- Whether `POST /quota/fetch` would succeed for any credential here; no quota provider is registered, and calling it could touch upstream.
- Whether the Keeper plugin's quota provider is supposed to register and did not, or whether Keeper quota is intentionally served only by Keeper's own API.
- The meaning of `available_in_plans` and `plan_type` as billing-mode evidence; they are plan/entitlement hints, not a billing model.
- The complete per-credential model lists: only one credential was sampled on `/credentials/models`.
- Alias provenance: OAuth aliases are readable from `/oauth-model-alias` (empty here), but OpenAI-compatibility aliases live in config and were not read.
- Whether the `v8.1.8` gateway differs materially from the local `v8.0.21` source in the handlers cited.
- Exact Keeper schemas remain unverified here and in #50.

## Quantitative findings

Live observations on 2026-12-08:

- **Credentials:** 10 total (9 `antigravity`, 1 `codex`); 2 disabled, 1 unavailable, statuses `active`, `disabled`, `error`; 1 with a cooldown item; 1 with quota signals and model quotas; 0 with `supports_quota: true`.
- **Credential model sample:** 6 models for the first credential; response fields `display_name`, `id`, `owned_by`, `type`.
- **Credential identifier shapes:** 10/10 `name` values email-bearing, 10/10 `label` email-bearing, 10/10 `account` email-bearing, 10/10 `id` email-bearing, 10/10 `path` email-bearing; `auth_index` 16 characters and 10/10 unique; `label` had 9 unique values for 10 credentials.
- **Plain `/v1/models`:** 100 models; only `created`, `id`, `object`, `owned_by`; ownership groups `antigravity` 6, `openai` 20, `opencode-go` 74.
- **`/v1/models?client_version=pi`:** 100 models, all 100 with `supported_reasoning_levels`; 6 distinct level sets (75× `low/medium/high`; 12× `low/medium/high/xhigh/max`; 8× `low/medium/high/xhigh/max/ultra`; 3× `minimal/low/medium/high`; 1× `low/medium/high/xhigh`; 1× `minimal/high`); defaults `medium` 94, `low` 5, `minimal` 1; 9 models with service tiers; 100 with `available_in_plans`; 6 with `supports_reasoning_effort_updates`; 100 with `supports_reasoning_summaries`; 13 with `supports_reasoning_summary_parameter`.
- **Static `model-definitions/claude`:** 20 models, 19 with `thinking`; 12 level-based and 7 budget-based; the union of levels is `high, low, max, medium, xhigh`; thinking object keys observed are `disable_type`, `dynamic_allowed`, `levels`, `max`, `min`, `zero_allowed`.
- **Quota providers:** 0 registered.
- **Provider extension cache:** 90 models, all reasoning-enabled, 6 distinct thinking maps, 6 with `compat`; cache timestamp 2026-12-08T08:31Z.
- **Local configuration structure (no secret values read out):** one `openai-compatibility` provider group with 38 models and 0 models carrying `thinking`; no OAuth model aliases; routing strategy present.

## Decision alternatives

1. **Consume only the safe read surfaces and mark the rest `unknown`.** Use `/v8/management/credentials`, `/credentials/models` (with a redacted identifier), `/v1/models?client_version=pi`, `/routing/model-definitions/:channel`, `/quota/providers` and passive quota/cooldown fields. Treat catalog effort as model-level advisory, not per-credential native capability. Lowest risk; leaves gaps explicit.
2. **Read the config surfaces for full fidelity.** `/v8/management/config` and the provider key endpoints give exact provider groups, per-model `thinking` and aliases, but return upstream keys and client keys. Rejected for a recommendation engine unless a redacting proxy or operator-authorized one-shot read is added.
3. **Treat static `model-definitions/:channel` as the effort authority.** It has explicit `ThinkingSupport`, but it is a channel catalog, not the live credential/route set, and it cannot say which account serves a model.
4. **Probe inference to discover native effort support.** Send requests at each level and observe acceptance. Highest fidelity, but it consumes quota, is state-changing in cost terms, and is outside this ticket's read-only budget. It would also need per-route authorization.
5. **Depend on the provider extension's cache.** Convenient and already maps levels to Pi, but it is a third-party derived artifact with no provenance and 90 of 100 live entries. Not authoritative for pi-model-fit.

## Recommended decision

Choose **alternative 1**, with these rules:

- Treat `/v8/management/credentials` as the account inventory and `/v1/models` as the model identity inventory, per ADR 0001, but never persist `name`, `label`, `account`, `email`, `id` or `path`. Use `auth_index` as the technical key and a locally derived, non-reversible label; do not adopt the ADR's "credential name" literally until the payload is redacted.
- Use `/v1/models?client_version=pi` for model-level reasoning metadata (`supported_reasoning_levels`, `default_reasoning_level`, `supports_reasoning_effort_updates`, summaries, context, modalities, service tiers, plan availability), recording provenance as "CPA catalog, model-level, template-or-override unproven".
- Use `/routing/model-definitions/:channel` only as channel-level corroboration for explicit `ThinkingSupport`, never as the live route capability.
- Use `/credentials/models?name=` only for one credential at a time after a redaction step, and record that the lookup currently requires an email-bearing identifier.
- Read quota only from passive `quota`/`model_quotas`/`cooldowns` fields and `/quota/providers`; do not call quota fetch/reset. Treat a missing signal as `unknown`, not "no quota".
- Do not read config or provider key endpoints for the recommendation path. If exact per-model `thinking` overrides are ever required, request a redacted upstream endpoint instead.
- Record billing mode as `unknown`; the closest evidence is `account_type`, `plan_type`, service tiers, plan availability and quota signals. Keep price and plan data in Keeper/model-fit's own evidence layer.

Genuinely missing upstream, with the smallest useful upstream change:

1. **Redacted credential summary.** Add fields or a view that omits `email`, `account`, `name`, `label`, `id` and `path`, or returns a stable masked label plus `auth_index`.
2. **`auth_index` lookup for models.** Accept `auth_index` on `/credentials/models` (and bulk `auth_index[]`) so callers do not need an email-bearing `name`.
3. **Per-credential resolved effort capability with provenance.** Return the effective `ThinkingSupport` for each credential/model (levels, default, min, max, zero-allowed, dynamic-allowed, disable type, mandatory reasoning, token-budget support) and whether it came from config, a static definition or a template default.
4. **Normalized quota snapshot.** Expose provider, credential `auth_index`, remaining/limit/used/reset as normalized numeric fields, keeping raw signals separately labelled.
5. **Billing-mode and price fields.** At minimum an explicit enum (subscription, API key, pay-as-you-go, free) with provenance; price can stay in Keeper.
6. **Reasoning translation introspection.** A read-only per-route report of accepted input reasoning fields and the translation/clamp/drop policy, or at least documented per-provider tables that match the code.

## Confidence

- **High:** route existence and auth modes; live status codes; field names on credentials, credential models, `/v1/models`, `/v1/models?client_version=pi` and model definitions; the absence of effort fields on credential surfaces; `auth_index` being the only non-PII identifier in the sampled response; the plain `/v1/models` four-field projection; no quota provider registered; no normalized billing-mode field in the inspected source.
- **Medium:** whether catalog reasoning levels represent native upstream capability or template defaults; the per-provider translation matrix; the meaning of plan/tier/quota signals; the completeness of the local config structure as a proxy for the live config.
- **Low:** billing-mode semantics, exact Keeper quota behaviour, and any claim that depends on the `v8.1.8` gateway matching the `v8.0.21` source checkout line-for-line.

## Trade-offs

- Using the rich `client_version=pi` catalog gives the only read-only effort metadata, but it may overstate native support and carries no provenance. Refusing it would leave effort entirely unknown.
- Requiring `auth_index` and redaction improves privacy but departs from ADR 0001's literal label rule and from the current API's required `name` parameter.
- Passive quota signals avoid upstream calls and side effects, but are provider-specific strings with no units, and only three providers emit them.
- Not reading config avoids credential exposure but leaves OpenAI-compatibility provider groups, per-model `thinking` overrides and aliases unobserved.
- A per-credential inference probe would settle native effort support but consumes quota and is not authorized here.
- Treating the static model definitions as authoritative would be simple, but it would conflate a channel catalog with live account/route state.

## Downstream implications

- `pi-model-fit` can populate its normalized effort-capability registry (ADR 0005) from the safe surfaces only, with `unknown` for per-credential native support, billing mode and normalized quota. It must never write back to CLIProxyAPI.
- The registry should key on `auth_index` plus model ID, not on credential names, and should record the catalog's model-level levels as advisory evidence with a provenance tag.
- The installed provider extension already converts catalog levels into Pi thinking maps; pi-model-fit should treat that as a consumer projection, not as independent evidence.
- Quota-aware ranking should consume Keeper/CPA evidence under map #19's ownership and must not reinterpret raw headers as exact remaining quota.
- Any exact per-credential effort or billing-mode requirement needs an upstream CLIProxyAPI change; until then, the recommendation output should state the missing fact and its reason rather than defaulting.
- A future ADR or amendment should reconcile ADR 0001's account-label rule with the observed email-bearing payload.

## Remaining blockers

- No safe per-credential effort-capability surface exists; only model-level catalog metadata and channel-level static definitions.
- No safe provider/account inventory for API-key provider groups; config endpoints return secrets.
- No normalized billing mode or price in CLIProxyAPI.
- No normalized quota endpoint in this deployment; plugin quota providers were empty, and quota fetch was not exercised.
- No `auth_index`-based model lookup; the current lookup needs an email-bearing credential name.
- No translation-introspection surface; translation behaviour is source-only.
- The running gateway `v8.1.8` is ahead of the local source checkout `v8.0.21`, so a few field-level details may need a later source refresh.
