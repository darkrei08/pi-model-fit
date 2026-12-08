# Applied reasoning effort: is it observable per route?

Wayfinder ticket #92 of map #91, `darkrei08/pi-model-fit`.

Every claim below carries one tag from `2026-12-08-evidence-confidence.md`:
`artifact-backed` (primary artifact, reproducible, read in full), `measured` (a
number I computed from a local artifact), `snippet-only` (a claim seen only in a
fragment or a third-party summary) or `opinion`.

## 1. Question and scope

Question: can the reasoning effort a route's backend actually applied be
observed per request, and from which signal, on Pi 1.8.0 through CLIProxyAPI
8.1.8?

Three values are named once and used consistently:

- **requested**: the label the client asked for (a Pi thinking level, or a
  model-name suffix).
- **sent / translated**: what the gateway put in the outbound provider request,
  after Pi's clamp and after the gateway's own clamp.
- **applied / delivered**: what the provider's model actually used.

No source read for this note reports the third value.

In scope: every read-only carrier reachable on this machine, in Pi 1.8.0, in the
CLIProxyAPI 8.1.8 gateway, in CPA Usage Keeper, and in the 2026-11-21 probe
artifacts.

Out of scope: quota accounting, whether reasoning tokens are billed separately
per provider, changes to aliases, roles or provider settings, any inference call
or quota spend, and any credential value.

Versions of record:

| Component | Identity | Evidence |
| --- | --- | --- |
| Pi runtime | 1.8.0, `/root/.pi/agent/install/releases/1.8.0/node_modules/@earendil-works/pi-coding-agent` | artifact-backed |
| Gateway running | image `cli-proxy-api:v8.1.8`, container up 28 hours | artifact-backed (`docker-compose.yml` line 9, `docker ps`) |
| Gateway source checkout | `router-for-me/CLIProxyAPI`, HEAD `54946fa3`, `git describe` `v8.0.21` | artifact-backed |
| Keeper source checkout | `darkrei08/cpa-usage-keeper`, HEAD `65449637` | artifact-backed |
| Probe | 2026-11-21, 37 routes, 159 route-effort rows, 636 task records | measured (`references/benchmarks/2026-11-21/summary.json`, `results.json`) |

The running gateway is ahead of the only local source checkout. A concrete
divergence: the running binary logs `thinking: processed config to apply |
[apply.go:496]`, while that call sits at lines 284, 394 and 564 of
`internal/thinking/apply.go` in the checkout. Line-level claims from the source
are therefore `artifact-backed` at `v8.0.21` and may lag `v8.1.8`.

## 2. Candidate carriers

A carrier is a field, log line or record where the effort could appear.

| Carrier | Exists in this deployment | Requested or delivered value | What exactly it distinguishes | Confidence |
| --- | --- | --- | --- | --- |
| Upstream response payload | yes as a payload, no effort field. Response translators write only reasoning token counts (`reasoning_tokens`, `thoughtsTokenCount`); no translator writes an effort label. | neither, only token counts | how many reasoning tokens the provider reported, never the level | artifact-backed |
| Pi session log, `thinkingLevel` on the assistant message | yes. 19,048 occurrences in 300 December session files. | requested, and not even clamped | the session's configured level at request time: it is set as `config.reasoning ?? "off"` on the result, while clamping happens later inside the provider stream function | artifact-backed (bundle `chunk-F5RK6SS3.js`, `chunk-3TDGKLEK.js`), measured (session files) |
| Pi session log, `providerThinkingLevel` | yes, only for models with `supportsMidConvoEffort`. 372 of 636 probe records carry it; 1,973 occurrences in 300 December session files, all `high` or `medium`. | requested, mapped through `thinkingLevelMap` | what Pi intended for a mid-conversation configuration update, not the main request's effort. It is recorded on requests that failed with zero tokens (32 `ultra` records), so it cannot be an applied value. | artifact-backed (bundle `openai-responses-AVMLOXIQ.js`), measured |
| Pi session log, `usage.reasoning` | yes when the provider reports it. 18,522 numeric occurrences in 300 December session files; in the probe 316 of 636 records numeric, 320 null. | delivered consequence (a count) | how much reasoning was produced, per provider accounting convention (section 3) | artifact-backed, measured |
| Usage event `reasoning_effort` (gateway Record, Redis usage payload, Keeper column `usage_events.reasoning_effort`) | yes in source: `WithReasoningEffort` stores the client-requested value, `SetTranslatedReasoningEffort` overwrites the same string. Keeper column added by migration `20260519_usage_event_reasoning_effort.go`. Runtime not called. | mixed: requested or sent depending on the executor path | In the plugin executor path the payload passed is the entry request (`handlers_execution.go`), so the value is entry-level requested; in the codex executor it is the outbound upstream body (`codex_executor_execute.go`), so it is post-clamp sent. One string, two meanings. | artifact-backed |
| Usage event `reasoning_tokens` and token breakdown | yes when the provider reports it | delivered consequence | how much reasoning the provider counted, and whether it is a subset of output (section 3) | artifact-backed |
| Provider response headers | headers exist, no effort header. Pi hands them to an `onResponse` hook; the session format has no header field; the gateway keeps them in `usage.Record.ResponseHeaders`, and the Keeper entity has no headers column. | neither | rate-limit and quota signals only | artifact-backed for the absent stored carriers |
| Gateway stdout log, debug `thinking:` lines | yes. `logs.debug: true`, `logging-to-file: false` in the deployment config; 8,114 `thinking: processed config to apply` lines and 16,348 `thinking:` lines measured in the running container's log. | sent (post gateway clamp): the validated config is printed immediately before `applier.Apply` | the level the gateway decided to send, including its own clamp, per request | artifact-backed, measured |
| Gateway request log (outbound body and response) | no. `logs.request-log: false` in the deployment config. | would be sent | the exact outbound payload including effort, if it were enabled | artifact-backed |
| Trace id / request id (`request_id`, `execution_id`, `trace_id` in Keeper; 8-hex id in gateway log lines) | yes: Keeper columns exist; 48,284 gateway log lines carry an 8-hex id. | neither | which request a record belongs to. It carries no effort by itself, and the `thinking:` lines carry `[--------]`, no id, so they cannot be joined to a usage event. | artifact-backed, measured |
| Keeper persistence (usage_events, archive, hourly and daily aggregates, pricing dimensions) | yes | the same mixed `reasoning_effort` plus `reasoning_tokens`; no second field for accepted or effective effort, no budget field | what the gateway published, and as a pricing dimension, how cost is multiplied | artifact-backed |
| Pi `pi-messages` event field `providerThinkingLevel` | not on this route: the converter copies it from the provider stream, but CLIProxyAPI has no `pi-messages` endpoint, so the route here cannot reach it. | potentially delivered | unreachable in this stack; whether any provider populates it is unknown | artifact-backed for unreachability |

Layer summary: the requested label is recorded in at least three places, the
sent value in at least two (gateway debug log, and the usage event on some
executor paths), and the applied value in none.

**Authoritative carrier: none exists, instrumentation required.** The closest is
the gateway debug log line, which carries the post-clamp sent value, but it has
no request id and is not persisted to a file.

## 3. Reasoning tokens as a proxy

Mechanism, from the gateway's usage parsing:

- OpenAI, Codex, xAI: `reasoning_tokens` is read from
  `completion_tokens_details.reasoning_tokens` or
  `output_tokens_details.reasoning_tokens`, and non-reasoning output is computed
  as raw output minus reasoning, clamped at zero. Reasoning is a subset of
  output. artifact-backed (`usage_helpers.go`).
- Anthropic: the code comments that thinking is a subset of `output_tokens` and
  subtracts it the same way. artifact-backed.
- Gemini and Antigravity: output is `candidatesTokenCount`, reasoning is
  `thoughtsTokenCount`, a separate field. Reasoning is not inside output.
  artifact-backed (`parseGeminiFamilyUsageDetail`).
- Other families: whichever field the translator maps, when present. unknown
  per family beyond the above.

So the same number means different things across families, and comparing
reasoning counts across families is invalid. Within one family it is a
consequence of the effort, not the effort.

Measured on the 2026-11-21 probe:

- 636 task records: 316 have a numeric reasoning count, 120 are above zero, 196
  are zero, 320 are null.
- 159 route-effort rows: 79 have at least one numeric count, 43 have at least one
  positive count, 36 are all zero, 80 have none.
- 37 routes: 5 show the maximum reasoning count non-decreasing across effort, 9
  are non-monotonic, 23 have fewer than two efforts with a positive count.
- Example of a non-monotonic route: `cliproxyapi/codex-auto-review` reaches
  maximum reasoning 15 at medium, 23 at high, 47 at xhigh and 17 at max.

When it works: same route, same task, provider reports reasoning, count above
zero. A monotone difference is weak positive evidence that the setting changed
something. It never names the level.

Where it breaks:

- the provider reports nothing (320 of 636 records);
- the task is easy enough that reasoning stays at zero regardless of level (36
  rows);
- the count also moves with task size and with pass or fail, so two tasks cannot
  be compared;
- cross-family accounting differs (subset versus separate);
- a clamp to a lower level can still show more reasoning than a harder task at a
  higher level;
- a failed request has no count at all (80 rows failed every task).

Per provider family:

| Family | Reported field | Inside output? | Proxy strength |
| --- | --- | --- | --- |
| OpenAI, Codex, xAI | `completion_tokens_details.reasoning_tokens` / `output_tokens_details.reasoning_tokens` | yes, subset | moderate when reported: zero means no reasoning or no report |
| Anthropic (Claude) | `output_tokens_details.thinking_tokens`, `thinking_tokens` | yes, subset | weak to moderate; adaptive mode reporting is unknown |
| Gemini, Antigravity | `thoughtsTokenCount` | no, separate | weak: thoughts may be withheld and are not part of output |
| Kimi, Interactions, others | `reasoning_tokens`, `total_thought_tokens` when mapped | unknown per family | unknown |

## 4. Minimum instrumentation

Goal: record, per route and request, the value that was applied, with
provenance, and never label a sent value as applied.

| Option | Component and change | Cost in calls | Risk of recording requested instead of applied |
| --- | --- | --- | --- |
| A. Second usage field `upstream_reasoning_effort` | CLIProxyAPI: capture the validated config at the applier call site into `usage.Record`, serialize it in the Redis payload. Keeper: one migration, entity field, API field. | 0 inference calls | High if named "effective": it is the post-clamp sent value, not the applied one. Low if named for what it is. |
| B. Enable `request-log` and read the outbound body through Keeper `/usage/events/:id/request-log` | Gateway config plus `CPA_REQUEST_LOG_ACCESS_ENABLED` (default false in Keeper source) | 0 inference calls | Medium: same sent value, but with the exact payload and request-id correlation. Retains full prompts and responses on disk. |
| C. Capture Pi's outbound payload with an extension hook and append a session entry | Pi extension only | 0 inference calls | High: records what Pi sent, before the gateway clamp, which duplicates an existing value. |
| D. Inference probe per route and level | probe plus quota | 636 calls per probe date (159 rows x 4 tasks, the 2026-11-21 shape), more for every route-effort added | Highest: the only observable is a consequence, so it can falsify but not confirm, and it spends quota. |
| E. Provider echo of applied effort | upstream provider | none local | The only option that would actually be applied; no provider in this stack returns it today. |

Minimum that would fill the `delivery` facet: A plus B, at zero inference calls.
That yields the sent value with request-id correlation and a cross-check against
the exact payload. It does not yield the applied value. Closing the gap really
needs E, which is not in this stack's control (opinion, supported by the absence
of any response-side effort field in the source).

## 5. Delivery verdicts

Per route and effort row:

- **verified**: a named carrier reports the applied level for that request and it
  equals the requested level, reproducibly. Without a carrier, no row can be
  verified, even when the request succeeded.
- **clamped**: a carrier reports an applied level different from the requested
  one, or a clamp authority is proven to apply to that route with that route's
  real supported levels known. The clamp authorities are Pi
  (`clampThinkingLevel`) and the gateway (`ValidateConfig`), but neither exposes
  the result per route.
- **unknown**: no carrier, or a requested-only carrier.

Which of the 159 probe rows can be classified today:

- 0 as verified, 0 as clamped.
- 80 rows failed all four tasks, so no delivery was observed at all.
- 79 rows have at least one pass, and 43 have a positive reasoning count; a
  positive count is a consequence, not a verdict on the level.
- 2 rows request a level the 2026-11-21 catalog does not declare (`off` on
  `cliproxyapi/claude-opus-4-6-thinking` and `cliproxyapi/claude-sonnet-4-6`);
  both failed every task. They stay unknown because Pi's handling of an
  undeclared level is a clamp rule, not an observed value.

One-line verdict table: `verified 0 | clamped 0 | unknown 159`.

## 6. Necessarily unknown

- The level any provider actually applied, for every request, on every route.
- Whether a live Keeper `reasoning_effort` is the requested or the translated
  value for a given request: it depends on the executor path, and no live call
  was made.
- Whether Pi session and workflow identifiers reach CLIProxyAPI and the Keeper.
- Whether request logging was ever enabled historically in this deployment.
- Per provider family, whether reasoning tokens count inside the output limit,
  beyond what the source shows for OpenAI and Anthropic (subset) and Gemini
  (separate).
- Whether any provider ever echoes the applied effort in its response. None does
  in the source read; an upstream change could add it.
- The gateway's per-route `ThinkingSupport` levels for the live 100 routes. Only
  channel-level static definitions are readable.
- How `ultra` travelled in the 2026-11-21 probe. Pi 1.8.0 has no `ultra` level
  (`EXTENDED_THINKING_LEVELS` is `off..max`, and the string `ultra` does not occur
  in the bundle), while the third-party provider extension declares it in its
  own map. The session records `providerThinkingLevel` `high` for all 32 `ultra`
  records, and all of them failed. Whether the probe used a Pi level or a
  model-name suffix is not determinable from the recorded artifacts.
- The Keeper's runtime schema version and whether the deployed build matches the
  checkout.

## 7. Sources

No URL was fetched for this note. All reads were local, plus issue reads through
`gh api`.

Issues, read with `gh api repos/darkrei08/pi-model-fit/issues/<n>` (`gh issue
view` fails on this repository with a Projects classic GraphQL error):

- #92 (this ticket), #91 (parent map), #78 (native controls), #77 (Keeper
  surfaces), #72 (gateway surfaces).

Repository notes:

- `references/research/2026-12-08-recommendation-algorithm.md`
- `references/research/2026-12-08-role-capability-schema.md`
- `references/research/2026-12-08-evidence-confidence.md`
- `references/research/2026-12-08-pricing-source-precedence.md`
- `references/research/2026-12-08-native-reasoning-controls.md`
- `references/research/2026-12-08-cpa-usage-keeper-surfaces.md`
- `references/research/2026-12-08-cliproxyapi-surfaces.md`

Repository artifacts and scripts:

- `references/benchmarks/2026-11-21/summary.json`, `results.json`, `raw.jsonl`,
  `report.md`
- `references/gateway-sync/2026-11-21/catalog.json`
- `scripts/rank-check.mjs`, `scripts/usage.mjs`, `scripts/catalog.mjs`,
  `scripts/cliproxyapi-catalog.mjs`, `scripts/benchmark.mjs`

CLIProxyAPI at `54946fa3`:

- `internal/thinking/types.go`, `internal/thinking/validate.go`,
  `internal/thinking/apply.go`
- `sdk/cliproxy/usage/manager.go`, `sdk/cliproxy/usage/accounting.go`
- `internal/runtime/executor/helps/usage_helpers.go`,
  `internal/runtime/executor/helps/logging_helpers.go`
- `internal/runtime/executor/codex_executor_execute.go`
- `sdk/api/handlers/handlers_execution.go`, `sdk/api/handlers/handlers_stream.go`
- `sdk/cliproxy/auth/conductor_execution.go`
- `internal/translator/**` (grep for effort and reasoning fields in request and
  response translators)

CPA Usage Keeper at `65449637`:

- `internal/entities/usage_event.go`, `internal/entities/usage_event_archive.go`
- `internal/service/redis_usage.go`
- `internal/repository/migration/20260519_usage_event_reasoning_effort.go`
- `internal/api/usage_events.go`, `internal/config/config.go`,
  `internal/overview/aggregate.go`, `internal/pricing/fields.go` (grep)

Pi 1.8.0:

- `docs/message-types.md`, `docs/session-format.md`, `docs/models.md`
- bundle chunks `openai-responses-AVMLOXIQ.js`,
  `openai-completions-QZF567FN.js`, `pi-messages-5Z2U3PEK.js`,
  `chunk-3TDGKLEK.js`, `chunk-6FED4JSS.js`, `chunk-F5RK6SS3.js`
- session files under `/root/.pi/agent/sessions` (300 December files scanned)

Deployment, read-only, no secret value read:

- `/root/git/personale/cliproxy/cliproxy-stack/docker-compose.yml`
- `/root/git/personale/cliproxy/cliproxy-stack/data/cliproxy/gitstore/config/config.yaml`
  (only the `logs:` keys were inspected)
- `docker ps` and `docker logs cliproxy-stack-cli-proxy-api-1`, filtered to
  `thinking:` lines and request-id counts
