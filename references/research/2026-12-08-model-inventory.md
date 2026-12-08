# Executable model inventory: routes, context, modalities and native effort

Wayfinder ticket #76 of map #66, `darkrei08/pi-model-fit`.

## Research question

Which model families, exact versions and capability sets are reachable through this Pi install and its gateway routes today, with which context and output limits, modalities, tool calling, structured outputs and native reasoning support?

## Sources consulted

All local reads and listings were made on **2026-12-08**. No inference request was made, no credential was read or printed, and every catalog was treated as untrusted metadata.

- `pi --list-models` (Pi 1.8.0, the live inventory: 127 rows).
- `/root/.pi/agent/cliproxyapi-models.json`: the provider extension's cache of the gateway catalog, `fetchedAt` 2026-12-08T11:32:00.992Z, 90 model entries, `stale: false` on all 90.
- `/root/.pi/agent/models-store.json`: cached provider catalog, `opencode-go` block with 33 entries.
- `/root/.pi/agent/settings.json`: `defaultThinkingLevel`, `modelThinkingLevels`, per-model `reserveTokens`.
- Pi 1.8.0 `docs/models-configuration.md` and `docs/models.md`: the meaning of `thinkingLevelMap`, `compat`, `cost`, `inputLimits`.
- Prior tickets: #72 (CLIProxyAPI surfaces), #73 (Pi Ext Roles contract), #75 (model-selection methodologies).

## Repositories, versions and commits

| Component | Identity | Version / timestamp |
| --- | --- | --- |
| Pi coding agent | `@earendil-works/pi-coding-agent` | 1.8.0 |
| CLIProxyAPI gateway | local deployment | v8.1.8 (as recorded in #72) |
| Gateway catalog cache | `/root/.pi/agent/cliproxyapi-models.json` | fetched 2026-12-08T11:32:00.992Z |
| Provider store cache | `/root/.pi/agent/models-store.json` | opencode-go block, 33 entries |
| `darkrei08/pi-model-fit` | branch `evolution` | `1e2ab44` before this note |

## Findings

### 1. The reachable surface is 52 model ids on up to three routes each

`pi --list-models` returns 127 rows: 90 under `cliproxyapi` (52 direct ids plus 38 `go/`-prefixed ids), 32 under `opencode-go`, and 5 `workflow` role aliases (`developer-model`, `oracle-model`, `researcher-model`, `reviewer-model`, `scout-model`). The union of distinct model ids is 52, so **122 executable model routes** plus 5 aliases that are not models.

The three route families:

- `cliproxyapi/<id>`: the gateway, direct credential.
- `cliproxyapi/go/<id>`: the gateway, OpenCode Go subscription credential.
- `opencode-go/<id>`: the OpenCode Go provider as Pi sees it.

### 2. A route is not an alias: the same model id has different limits per route

`gpt-5.6-luna` is 272K context and 128K max output on the direct gateway route, 1.1M and 16.4K on the `go/` route, and 1.1M and 128K on `opencode-go`. The context window is a property of the route, not of the model id. Keying evidence by model id alone would silently merge incompatible rows.

### 3. Effort is declared per route, with 17 distinct native signatures

From `thinkingLevelMap` (Pi semantics: a string is the provider value sent for that level, `null` hides the level, an omitted level uses the provider default for off..high):

| Route family | Highest level offered | Entries |
| --- | --- | ---: |
| cliproxyapi | `ultra` | 8 |
| cliproxyapi | `max` | 2 |
| cliproxyapi | `xhigh` | 1 |
| cliproxyapi | `high` | 79 |
| opencode-go | `max` | 13 |
| opencode-go | `high` | 3 |
| opencode-go | `xhigh` | 3 |
| opencode-go | no map declared | 14 |

- `off` is hidden on all 90 gateway entries and on 14 of the 19 mapped `opencode-go` entries: reasoning cannot be disabled on nearly every route. Only `gpt-6-luna`, `hy4` and `hy4-flash` on `opencode-go` map `off` to a native value (`none`), and `claude-haiku-5-5` and `deepseek-v4-pro` omit `off` and therefore fall back to the provider default.
- The 8 `ultra` entries are all OpenAI-family models on the direct gateway route (`gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6.2-astra`, `gpt-6.2-sol`).
- The same model id can map differently per route: `gpt-6-luna` tops at `max` on the direct and `opencode-go` routes but at `high` on `go/`.

### 4. Default effort is operator configuration, not a provider fact

`settings.json` sets `defaultThinkingLevel: "high"` and nine per-model overrides (`gpt-6-luna` at `medium`, `gemini-4-hydrogen-xhigh` at `high`, and seven at `high`). These are Pi-side defaults; the provider's own default is not exposed.

### 5. Context and output limits span four orders of magnitude

On chat routes the context window runs from 64K (`jev-1.14`) to 4.2M (`subq-savant-1.4-free`), and the maximum output from 16.4K to 4.2M (`subq-savant-1.4-free` on `opencode-go`; 1M for `kimi-k3` and `kimi-k3.1-pro`). The three embedding models (`gemini-embedding-2`, `qwen3-embedding-8b`, `text-embedding-3-small`) are listed with 8.2K/32.8K context, `thinking: yes` and `input: text+image`: the listing's coarse booleans are meaningless for them, so they must be excluded from chat comparisons.

### 6. Tool calling and structured output are not declared per model

Pi's model schema has no per-model tool-calling field: function tools are provided by the API and the harness. What exists is a `compat` layer for verified differences. On the reachable routes:

- `supportsStrictMode` (strict JSON-schema function tools) is set for 16 `opencode-go` models (`beam-contributor`, `deepseek-v4-pro`, `deepseek-v4.1-flash`, `glm-5.3`, `glm-5.3-flash`, `glm-5.4`, `hy4`, `hy4-flash`, `iceman-contributor-free`, `kimi-k3`, `kimi-k3.1-pro`, `longcat-2.5`, `mimo-v2.6-flash`, `mimo-v2.6-pro`, `minimax-m3.1-flash`, `step-5`), and for none of the gateway entries.
- No route declares `supportsThinkingTokenBudget` or `thinkingTokenBudgetField`: no explicit reasoning-token budget is configured anywhere.
- No route declares `supportsReasoningEffort`; Pi auto-detects the reasoning parameter format from the provider URL and applies `thinkingLevelMap`.
- The only gateway `compat` flag is `supportsMidConvoEffort` (8 models), so effort changes there can keep the prompt cache.

### 7. Catalog hygiene: the store cache disagrees with the live listing

- `models-store.json` lists three `opencode-go` models the route does not list (`gemini-decision-1`, `gpt-6-luna-decision`, `jev-1.14`).
- Two listed `opencode-go` models have no store entry (`hy3`, `hy4-preview`).
- The gateway cache is consistent with the listing: zero cache ids are missing from `pi --list-models`.

The live listing is authoritative; a cached catalog is evidence of a past fetch, not of reachability.

### 8. Cost metadata exists per route and is not used here

Every gateway entry carries input/output/cache-read/cache-write prices; 13 entries have request-wide input tiers (for example a higher rate above 272K input). The `opencode-go` entries carry cost too. Price normalization is ticket #77/WF-022 work, not this inventory.

## Route inventory

Generated from `pi --list-models` and the two caches by `/tmp/inventory.mjs` in the session; the script is throwaway and the exact inputs are listed above. `ctx/max-out/effort ceiling`; `—` means the route does not serve that id; `undeclared` means the route has no `thinkingLevelMap`.

| model | cliproxyapi | cliproxyapi go/ | opencode-go | input | configured default |
| --- | --- | --- | --- | --- | --- |
| `beam-contributor` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/131.1K/max | text+image |  |
| `claude-haiku-5-5` | 1M/16.4K/high | 1M/16.4K/high | 1M/128K/max | text+image |  |
| `deepseek-v4-pro` | 1M/16.4K/high | 1M/16.4K/high | 1M/384K/max | text+image |  |
| `deepseek-v4.1-flash` | 1M/16.4K/high | 1M/16.4K/high | 1M/384K/max | text+image | high |
| `gemini-3-flash` | 1.0M/65.5K/high | — | — | text+image |  |
| `gemini-3.1-flash-image` | 272K/16.4K/high | — | — | text+image |  |
| `gemini-3.1-flash-lite` | 1.0M/65.5K/high | — | — | text+image |  |
| `gemini-3.5-flash-lite` | 1.0M/65.5K/high | — | — | text+image |  |
| `gemini-3.8-flash-tiered` | 1.0M/65.5K/high | — | — | text+image |  |
| `gemini-4-argon` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/65.5K/high | text+image |  |
| `gemini-4-hydrogen-xhigh` | 1.0M/65.5K/xhigh | — | — | text+image | high |
| `gemini-decision-1` | 262.1K/16.4K/high | 262.1K/16.4K/high | — | text+image |  |
| `gemini-embedding-2` | 8.2K/16.4K/high | 8.2K/16.4K/high | — | text+image |  |
| `glm-5.3` | 1M/16.4K/high | 1M/16.4K/high | 1M/131.1K/max | text+image |  |
| `glm-5.3-flash` | 1M/16.4K/high | 1M/16.4K/high | 1M/131.1K/max | text+image |  |
| `glm-5.4` | 1M/16.4K/high | 1M/16.4K/high | 1M/131.1K/max | text+image |  |
| `gpt-5.6-luna` | 272K/128K/max | 1.1M/16.4K/high | 1.1M/128K/max | text+image | high |
| `gpt-5.6-sol` | 272K/128K/ultra | — | — | text+image |  |
| `gpt-5.6-terra` | 272K/128K/ultra | — | — | text+image |  |
| `gpt-6-astra` | 272K/128K/ultra | — | — | text+image |  |
| `gpt-6-luna` | 272K/128K/max | 1.1M/16.4K/high | 1.1M/128K/max | text+image | medium |
| `gpt-6-luna-decision` | 1.1M/16.4K/high | 1.1M/16.4K/high | — | text+image |  |
| `gpt-6-sol` | 272K/128K/ultra | — | — | text+image | high |
| `gpt-6.1-sol` | 500K/128K/ultra | — | — | text+image | high |
| `gpt-6.1-terra` | 500K/128K/ultra | — | — | text+image |  |
| `gpt-6.2-astra` | 272K/128K/ultra | — | — | text+image |  |
| `gpt-6.2-sol` | 500K/128K/ultra | — | — | text+image | high |
| `grok-4.7` | 500K/16.4K/high | 500K/16.4K/high | 500K/500K/xhigh | text+image |  |
| `hy3` | 256K/16.4K/high | 256K/16.4K/high | 256K/128K/undeclared | text+image |  |
| `hy4` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/65.5K/high | text+image |  |
| `hy4-flash` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/65.5K/high | text+image |  |
| `hy4-preview` | 272K/16.4K/high | 272K/16.4K/high | 1.0M/65.5K/undeclared | text+image |  |
| `iceman-contributor-free` | 262.1K/16.4K/high | 262.1K/16.4K/high | 262.1K/131.1K/undeclared | text+image |  |
| `jev-1.14` | 64K/16.4K/high | 64K/16.4K/high | — | text+image |  |
| `kimi-k3` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/1.0M/max | text+image |  |
| `kimi-k3.1-pro` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/1.0M/max | text+image |  |
| `longcat-2.5` | 1M/16.4K/high | 1M/16.4K/high | 1M/262.1K/undeclared | text+image |  |
| `mimo-v2.6-flash` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/131.1K/undeclared | text+image |  |
| `mimo-v2.6-pro` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/131.1K/undeclared | text+image |  |
| `minimax-m3` | 1M/16.4K/high | 1M/16.4K/high | 1M/131.1K/undeclared | text+image |  |
| `minimax-m3.1-flash` | 1M/16.4K/high | 1M/16.4K/high | 1M/524.3K/max | text+image |  |
| `minimax-m4` | 1M/16.4K/high | 1M/16.4K/high | 1M/262.1K/undeclared | text+image |  |
| `muse-spark-1.2-contributor` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/131.1K/xhigh | text+image |  |
| `muse-spark-1.3-contributor` | 1.0M/16.4K/high | 1.0M/16.4K/high | 1.0M/131.1K/xhigh | text+image |  |
| `qwen3-embedding-8b` | 32.8K/16.4K/high | 32.8K/16.4K/high | — | text+image |  |
| `qwen3.7-plus` | 1M/16.4K/high | 1M/16.4K/high | 1M/65.5K/undeclared | text+image |  |
| `qwen3.8-flash` | 1M/16.4K/high | 1M/16.4K/high | 1M/131.1K/undeclared | text+image |  |
| `qwen3.8-max` | 1M/16.4K/high | 1M/16.4K/high | 1M/131.1K/undeclared | text+image |  |
| `qwen4-max` | 1M/16.4K/high | 1M/16.4K/high | 1M/262.1K/undeclared | text+image |  |
| `step-5` | 1M/16.4K/high | 1M/16.4K/high | 1M/65.5K/undeclared | text+image |  |
| `subq-savant-1.4-free` | 4.2M/16.4K/high | 4.2M/16.4K/high | 4.2M/4.2M/max | text+image |  |
| `text-embedding-3-small` | 8.2K/16.4K/high | 8.2K/16.4K/high | — | text+image |  |

## Contradictory evidence

- The `opencode-go` store cache and the live listing disagree in both directions (3 stale entries, 2 unlisted models). Neither cache is authoritative over the listing.
- `pi --list-models` reports `thinking: yes` for every row, including embedding models and routes with no declared effort map. The boolean is too coarse to be effort evidence.
- `input: text+image` comes from the cache for every model, including embedding models that cannot accept images. The field is a route-level default, not a per-model verified capability.

## Unknowns

- Exact model snapshot or release date: the ids are versioned names, but no snapshot identifier or date is exposed locally.
- Effective effort: only the requested value is observable; the provider's accepted or effective effort is not reported.
- Provider-reported reasoning tokens, and whether reasoning tokens count toward output limits or are billed separately.
- Adaptive reasoning support: not declared on any route.
- Whether the gateway translates or drops effort values: the upstream half is in #72; no live inference was performed here.
- Tool-calling and structured-output behavior per model: provided by the harness/API, only strict-mode compat is declared.

## Downstream implications

- **IMP-001/IMP-002**: the registry key must be `provider route + model id`, with context, max output, modalities, native effort map and its source timestamp per route; a model-id-only key is proven wrong by finding 2.
- **WF-012 (native reasoning controls)**: the residual work is per-provider parameter names and effective-effort observability, not the local inventory.
- **WF-016/WF-018**: rows must carry the route identity, the declared effort ceiling and the "declared versus effective" gap.
- **Effort registry schema**: `can_disable_reasoning` is false on 90/90 gateway routes, `accepts_token_budget` is undeclared everywhere, `adaptive_reasoning` is undeclared everywhere.
