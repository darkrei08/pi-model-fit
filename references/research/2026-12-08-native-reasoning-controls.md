# Native reasoning controls per provider family

Wayfinder ticket #78 of map #66, `darkrei08/pi-model-fit`.

## Research question

For each reachable provider route, what are the native reasoning controls: the exact parameter name and accepted values (effort enum, token budget, adaptive mode), the default, the minimum and maximum, whether reasoning can be disabled, whether reasoning is mandatory, whether the provider reports actual reasoning-token usage, and whether reasoning tokens count toward output limits or are billed separately?

## Sources consulted

- CLIProxyAPI source checkout `/root/git/ref/router-for-me/CLIProxyAPI`, `origin` `router-for-me/CLIProxyAPI`, branch `main`, HEAD `54946fa3` (`v8.0.21` by `git describe`; untracked `.gga` only). Files read: `internal/thinking/types.go`, `convert.go`, `validate.go`, `apply.go`, `provider/{openai,codex,xai,claude,gemini,antigravity,kimi,interactions}/apply.go`, `sdk/cliproxy/usage/manager.go`, `internal/runtime/executor/helps/usage_helpers.go`.
- Pi 1.8.0 `docs/models.md` and `docs/models-configuration.md` (local install).
- `/root/.pi/agent/cliproxyapi-models.json` (the local catalog, 2026-12-08T11:32Z; effort maps summarized in #76).
- Prior tickets: #72 (gateway surfaces), #73 (Pi Ext Roles), #76 (route inventory), #77 (Keeper fields).

The running gateway is `v8.1.8` (per #72) while the only local source checkout is `v8.0.21`: facts below are read at `54946fa3` and may lag the running binary.

## Findings

### 1. The gateway is the translation layer between Pi's level and the provider parameter

Pi sends one unified thinking level or budget; CLIProxyAPI rewrites the upstream request per provider family (`internal/thinking/provider/*/apply.go`).

| Provider family | Request field(s) written | Source |
| --- | --- | --- |
| `openai` (chat completions) | `reasoning_effort` (string) | `provider/openai/apply.go` |
| `codex` (OpenAI Responses) | `reasoning.effort` | `provider/codex/apply.go` |
| `xai` | `reasoning.effort` (embeds the codex applier) | `provider/xai/apply.go` |
| `claude` | manual: `thinking.type=enabled` + `thinking.budget_tokens`; adaptive: `thinking.type=adaptive` + `output_config.effort`; disabled: `thinking.type=disabled` | `provider/claude/apply.go` |
| `gemini` | 2.5: `generationConfig.thinkingConfig.thinkingBudget`; 3.x: `thinkingConfig.thinkingLevel`; `includeThoughts` preserved | `provider/gemini/apply.go` |
| `antigravity` | same as Gemini but nested under `request.generationConfig` | `provider/antigravity/apply.go` |
| `kimi` | `thinking.type` + `thinking.effort`, and deletes any `reasoning_effort` | `provider/kimi/apply.go` |
| `interactions` | `generation_config.thinking_level`, `generation_config.thinking_summaries` | `provider/interactions/apply.go` |

So the native parameter name is a property of the upstream family, not of the model id, and it is not the same as the Pi-level label.

### 2. Equal labels are not equal compute

`internal/thinking/convert.go` maps a level to a budget with a fixed table: `minimal` 512, `low` 1024, `medium` 8192, `high` 24576, `xhigh` 32768, `max` 128000. This is CLIProxyAPI's own semantic scale, used when a level must become a numeric budget for a budget-only provider. It is not any provider's native scale, so "high" on a level-only provider and "high" converted to 24576 tokens elsewhere are different amounts of compute.

### 3. There are two silent clamps in series

Pi hides levels a route does not map (`thinkingLevelMap` with `null`, per Pi docs). CLIProxyAPI then clamps again: `ValidateConfig` in `internal/thinking/validate.go` clamps level and budget against the gateway's own `registry.ModelInfo` (`ThinkingSupport.Min/Max/Levels/ZeroAllowed`, `clampLevel`, `clampBudget`). The two registries are maintained by different projects.

### 4. Effort provenance in usage events is ambiguous

`sdk/cliproxy/usage/manager.go` documents `ReasoningEffort` as the "translated upstream thinking level", while `WithReasoningEffort` stores the "client-requested reasoning effort". `usage_helpers.go` seeds the value from the context and may overwrite it with `SetTranslatedReasoningEffort` from the translated payload. One stored string therefore carries either the requested or the translated value depending on the path, and never the effective value actually used by the provider.

### 5. Reasoning-token accounting is provider-payload dependent

`usage_helpers.go` reads `completion_tokens_details.reasoning_tokens` or `output_tokens_details.reasoning_tokens`. When the provider reports reasoning as a subset of output, non-reasoning output is `raw output - reasoning`; when reasoning exceeds the raw output, non-reasoning output is clamped to 0 instead of going negative. Whether reasoning is inside the output limit is therefore a property of the provider payload, not something the gateway normalizes to one rule.

### 6. Disabling reasoning is a per-model property, not a per-provider one

- OpenAI, Codex, xAI: `none` is sent only when the model declares `ZeroAllowed` or a `none` level, otherwise the lowest supported level is used.
- Claude: explicit `thinking.type=disabled`; the manual path deletes `budget_tokens` and `output_config.effort`.
- Gemini: `thinkingConfig` is deleted only when budget is 0 and no level is given; otherwise the level is clamped.
- Kimi: `thinking.type=disabled`.

This matches the local catalog, where `off` is hidden on nearly every route (#76).

### 7. `ultra` is declared locally but absent from this gateway source

The local `thinkingLevelMap` advertises `ultra` on 8 OpenAI-family routes, but `internal/thinking/types.go` stops at `LevelMax` (`max`). Either the running v8.1.8 added `ultra`, or the provider extension maps it to something else. Unresolved at this checkout; do not treat `ultra` as a verified gateway-native level.

## Contradictory evidence

- Declared versus accepted: Pi's map declares a level, the gateway may clamp it, and the provider may ignore it. Three layers, one observable value (the request we sent).
- Local catalog (`v8.1.8` behaviour) versus local source (`v8.0.21`): the `ultra` discrepancy is the concrete symptom.
- Usage events label one field as both requested and translated in different code paths.

## Unknowns

- Which local model id routes to which upstream applier family: that lives in the gateway's routing configuration, not read here.
- Default effort when no level is sent, per provider.
- Whether reasoning tokens are billed separately per provider: that is provider billing documentation, not consulted in this ticket.
- Effective effort per response: not reported anywhere in the stack.

## Downstream implications

- **IMP-002 (effort capability registry)** fields this evidence supports: `native_parameter_name` per upstream family, `accepted_values` from the gateway enum, `budget_conversion` (the gateway table, marked as a local convention), `clamp_authorities` (Pi and gateway), `can_disable` per model, `reports_reasoning_tokens` (payload dependent), `counts_toward_output` (payload dependent, not normalized), `effective_effort` = `unknown`.
- **WF-016**: a row records the requested level and the upstream family, never just the level label.
- **WF-036**: an alias contract should carry a capability requirement, since the same label means different compute per family.

## Sources

| Source | Identity | Retrieved |
| --- | --- | --- |
| CLIProxyAPI | https://github.com/router-for-me/CLIProxyAPI, HEAD `54946fa3` | 2026-12-08 |
| Pi model docs | `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent/docs/models.md` | 2026-12-08 |
| Pi configuration reference | same tree, `docs/models-configuration.md` | 2026-12-08 |
| Local gateway catalog | `/root/.pi/agent/cliproxyapi-models.json` | 2026-12-08T11:32Z |
