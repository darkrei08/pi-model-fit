# Pricing, limit and plan-allowance source precedence

Wayfinder ticket #89 of map #66, `darkrei08/pi-model-fit`.

## Question

Which sources must be read, in which order, to keep prices, context limits and plan allowances current, and how is a refresh proven complete: which official endpoints and pages are authoritative per provider, which catalogs are only cross-checks, how often each changes, and what makes a refresh auditable.

## Scope and method

- Retrieved every cited page or endpoint on **2026-12-08** with a bounded HTTP GET. Status is recorded in the source inventory below.
- Ran three read-only commands on 2026-12-08: `node scripts/catalog.mjs --json` (exit 0), `node scripts/inventory.mjs --table` (exit 0), `node scripts/drift.mjs ~/.pi/agent/models.json` (exit 1, one drift).
- No credential was used, no authenticated CLIProxyAPI catalog was read, no quota experiment was run and no inference call was made.
- Confidence labels follow `references/research/2026-12-08-evidence-confidence.md`: `artifact-backed`, `measured`, `snippet-only`, `opinion`. A row gets the highest level it fully meets.
- Values marked `estimated` or `assumed` are never put in a measured column.

## 1. Source precedence

### 1.1 The rule in one paragraph

Route shape beats vendor specification for what a harness will accept. The vendor's official page beats every catalog for what a model can do and what an API call costs. The vendor's plan page beats every derived local file for what a subscription includes. Public catalogs (`models.dev`, LiteLLM) and local derived registries (`plan-allowances.json`, `provider-index.json`) are cross-checks: they can expose a disagreement, but they never decide a value on their own. A model is not a route: the same model ID can carry different context, output and effort metadata on two routes, and the route value is the one a recommendation must use.

Precedence tiers, highest first:

1. **Runtime shape**: the live Pi listing (`pi --list-models`), the pi.dev provider catalog, and the authenticated CLIProxyAPI catalog for `cliproxyapi/*` routes.
2. **Vendor official source**: the provider's model page for capability, its pricing page for list price, its plan page for allowance, its help page for window semantics.
3. **Gateway observed signal**: passive quota headers, cooldowns and usage meters. These describe current consumption, not the published allowance.
4. **Public catalog cross-check**: models.dev, LiteLLM.
5. **Local derived memory**: `references/plan-allowances.json`, `references/plan-quota-matrix.md`, `references/provider-index.json`, and the local Pi `models.json`. These carry an access date and can be stale.

### 1.2 Source inventory

All URLs below returned HTTP 200 on 2026-12-08 unless the row says otherwise. "Not read" means no credential or no safe surface existed; it is not a silent pass.

| ID | Source | URL | Establishes | Confidence |
| --- | --- | --- | --- | --- |
| PIM | Live Pi listing, via `node scripts/inventory.mjs` | local command `pi --list-models` | Which routes this Pi install lists, with context, max output and thinking capability | artifact-backed |
| PI-OAI | Pi.dev catalog, openai-codex | https://pi.dev/api/models/providers/openai-codex | Pi route metadata: cost, context, max output, thinking level map | artifact-backed |
| PI-AN | Pi.dev catalog, anthropic | https://pi.dev/api/models/providers/anthropic | Same, Anthropic routes | artifact-backed |
| PI-G | Pi.dev catalog, google | https://pi.dev/api/models/providers/google | Same, Google routes | artifact-backed |
| PI-OC | Pi.dev catalog, opencode-go | https://pi.dev/api/models/providers/opencode-go | Same, OpenCode Go routes | artifact-backed |
| PI-INDEX | Pi.dev provider index | https://pi.dev/api/models/providers/ | Provider discovery only; returned 501 on 2026-11-21 per `source-index.json`, so fetch each provider endpoint directly | measured (prior) |
| OAI-M | OpenAI API models | https://developers.openai.com/api/docs/models | Model capability, reasoning levels, context, max output, input/output price | artifact-backed |
| OAI-P | OpenAI API pricing | https://developers.openai.com/api/docs/pricing | Standard, batch, flex, fast and prompt-cache prices | artifact-backed |
| OAI-C | OpenAI Codex pricing | https://chatgpt.com/codex/pricing/ | ChatGPT plan structure, shared allowance, per-model usage ranges | artifact-backed |
| OAI-R | OpenAI Help, how resets work in Codex | https://help.openai.com/en/articles/20001498-how-resets-work-in-codex | Plan allowance types (monthly, 5-hour, weekly), banked and paid resets | artifact-backed |
| AN-M | Anthropic models overview | https://platform.claude.com/docs/en/models/overview | Context, max output, thinking capability, default effort, model IDs | artifact-backed |
| AN-P | Anthropic pricing | https://www.anthropic.com/pricing | Per-model input/output/cache prices and the plan comparison (5-hour, weekly, credits) | artifact-backed |
| AN-L | Anthropic usage and length limits | https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work | 5-hour session and weekly window semantics | artifact-backed |
| G-M | Gemini API models | https://ai.google.dev/gemini-api/docs/models | Context, max output, modalities per model | artifact-backed |
| G-P | Gemini API pricing | https://ai.google.dev/gemini-api/docs/pricing | Input, output and context-caching prices per model and tier | artifact-backed |
| G-T | Gemini thinking | https://aistudio.google.com/docs/thinking | Per-model thinking levels and defaults | artifact-backed |
| AG-P | Antigravity plans | https://antigravity.google/docs/plans/ | Plan quota language: weekly, 5-hour refresh, work-based limits, credit overages | artifact-backed |
| OC-D | OpenCode Go | https://opencode.ai/docs/console/go/ | Plan prices, allowance percentages and window rules, request estimates | artifact-backed |
| OC-M | OpenCode Go models | https://opencode.ai/inference/go/v1/models | Per-model limits, prices, cache price, peak multipliers, effort, per-plan monthly USD | artifact-backed |
| CPA | CLIProxyAPI authenticated catalog | `GET /v1/models?client_version=pi` on the local gateway | Gateway runtime context, max output, effort levels, plan hints | not read here (needs a client key); prior evidence in #72 |
| CPA-Q | CLIProxyAPI passive quota fields | `/v8/management/credentials` | Observed quota headers and cooldowns for claude, codex, devin only | not read here; prior evidence in #72 and #79 |
| MD | models.dev catalog | https://models.dev/api.json | Cross-provider model, cost and limit metadata | artifact-backed as a fetch; cross-check only |
| LL | LiteLLM price map | https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | Cross-provider per-token cost and max-token metadata | artifact-backed as a fetch; cross-check only |
| LOCAL | Local Pi `models.json` | `~/.pi/agent/models.json` | Local route overrides Pi loads at runtime | artifact-backed |
| USAGE | Local session logs | `node scripts/usage.mjs --table` | Observed tokens and API-equivalent cost per route and window | measured |
| PLAN | Local plan detection | `node scripts/plan.mjs` | Plan names detected from `auth.json` and `ha.json`; never an allowance number | measured (names only) |
| QMATRIX | Local allowance memory | `references/plan-allowances.json`, `references/plan-quota-matrix.md` | Dated operator memory of published allowances | artifact-backed memory, not a source |

Measured catalog sizes on 2026-12-08: models.dev returned 329 providers and 10,013 models (6,871,632 bytes); LiteLLM returned 7,345 entries (5,393,596 bytes).

### 1.3 Precedence by provider family and field

Notation: "wins" is the source that decides the value used. "Report" means the value is shown next to it when different. "Cross-check" means the source may only flag a disagreement.

#### openai-codex (native `openai-codex/*` and gateway `cliproxyapi/gpt-*`)

| Field | Wins | Report next to it | Cross-check only | Confidence |
| --- | --- | --- | --- | --- |
| Input price | OAI-P standard tier for API billing; PI-OAI `cost.input` for the value Pi displays on the route | OAI-M per-model price; long-context tier price | MD, LL | artifact-backed |
| Output price | OAI-P standard tier; PI-OAI `cost.output` for the Pi route | OAI-M; long-context tier | MD, LL | artifact-backed |
| Cache price | OAI-P cached input and cache-write prices; PI-OAI `cost.cacheRead` and `cost.cacheWrite` | Tiered cache prices | MD, LL | artifact-backed |
| Context window | PI-OAI or PIM for the Pi route; CPA registered `context_window` for a `cliproxyapi/gpt-*` route | OAI-M model ceiling; MD; LL `max_input_tokens` when it differs (an input cap, not a context window) | LL, MD for the route | measured |
| Max output | PIM or PI-OAI `maxTokens`; CPA `max_tokens` for a gateway route | OAI-M max output | MD `limit.output`, LL `max_output_tokens` | measured |
| Effort levels | PI-OAI `thinkingLevelMap` for a native route; CPA `supported_reasoning_levels` for a gateway route | OAI-M documented native levels; runtime-only mappings such as `off` and `minimal` are labelled as mappings | MD and LL reasoning booleans | artifact-backed for runtime; measured for vendor |
| Plan allowance | OAI-C plan structure and usage ranges; OAI-R allowance types | PLAN detected plan name; QMATRIX dated memory | MD, LL and PI publish none; CPA credential `plan_type` is a hint only | artifact-backed for types; unknown for numbers |
| Quota window | OAI-R for 5-hour, weekly and monthly allowance types; the Codex usage dashboard or `/status` for current remaining | CPA-Q passive headers; USAGE observed consumption | Keeper UI | artifact-backed for types; unknown for anchoring |

#### anthropic (native `anthropic/*` and gateway `cliproxyapi/claude-*`)

| Field | Wins | Report next to it | Cross-check only | Confidence |
| --- | --- | --- | --- | --- |
| Input price | AN-P per-model standard price; PI-AN for the Pi route | AN-M model identity | MD, LL | artifact-backed |
| Output price | AN-P; PI-AN | AN-M | MD, LL | artifact-backed |
| Cache price | AN-P cache read and write; PI-AN `cost.cacheRead` and `cost.cacheWrite` | Batch discount when the workload is batch | MD, LL | artifact-backed |
| Context window | PI-AN or PIM for the Pi route; CPA for a gateway route | AN-M context | MD, LL | measured |
| Max output | PIM or PI-AN; CPA for a gateway route | AN-M max output | MD, LL | measured |
| Effort levels | PI-AN `thinkingLevelMap`; CPA levels for a gateway route | AN-M thinking capability and default effort | MD, LL | artifact-backed for runtime; measured for vendor |
| Plan allowance | AN-P plan comparison; AN-L for what the windows mean | PLAN detected plan name; QMATRIX | MD, LL and PI publish none | artifact-backed for structure; unknown for numbers |
| Quota window | AN-L for 5-hour first-use and weekly fixed reset; the Claude usage screen for current remaining | CPA-Q passive quota; USAGE observed consumption | Keeper UI | artifact-backed |

#### google / antigravity (native `google/*` and gateway `cliproxyapi/gemini-*`)

| Field | Wins | Report next to it | Cross-check only | Confidence |
| --- | --- | --- | --- | --- |
| Input price | G-P paid tier per model; PI-G for the Pi route | Free tier when the route is on it | MD, LL | artifact-backed |
| Output price | G-P; PI-G | Thinking tokens are included in output billing per G-P | MD, LL | artifact-backed |
| Cache price | G-P context-caching price; PI-G cache fields | Whether explicit caching is supported for that model | MD, LL | artifact-backed |
| Context window | PI-G or PIM; CPA for a gateway route | G-M context | MD, LL | measured |
| Max output | PIM or PI-G; CPA for a gateway route | G-M max output | MD, LL | measured |
| Effort levels | PI-G `thinkingLevelMap`; CPA levels for a gateway route | G-T per-model levels and defaults | MD, LL | artifact-backed for runtime; measured for vendor |
| Plan allowance | AG-P | QMATRIX; PLAN does not detect a Gemini plan tier | MD, LL and PI publish none | artifact-backed for structure; unknown for numbers |
| Quota window | AG-P for 5-hour refresh, weekly limit and work-based consumption | CPA-Q has no Antigravity quota signal; USAGE observed consumption | Keeper UI | artifact-backed for structure; unknown for anchoring |

#### opencode-go (native `opencode-go/*` and gateway `cliproxyapi/go/*`)

| Field | Wins | Report next to it | Cross-check only | Confidence |
| --- | --- | --- | --- | --- |
| Input price | OC-M `cost.text.input.price`, including a peak multiplier when active; OC-D for the plan view | PI-OC route value | MD, LL | artifact-backed |
| Output price | OC-M `cost.text.output.price`; OC-D | PI-OC | MD, LL | artifact-backed |
| Cache price | OC-M `cost.text.input.cache.read`; PI-OC `cacheRead` | Peak multiplier applies to cache too | MD, LL | artifact-backed |
| Context window | OC-M `limit.context`; PIM or PI-OC for the Pi route; CPA for the gateway route | MD, LL | MD, LL | artifact-backed |
| Max output | OC-M `limit.output`; PIM or PI-OC; CPA for the gateway route | MD, LL | MD, LL | artifact-backed |
| Effort levels | OC-M `capabilities.reasoning.effort`; PI-OC `thinkingLevelMap`; CPA for the gateway route | MD and LL reasoning booleans | MD, LL | artifact-backed |
| Plan allowance | OC-D plan price and window percentages; OC-M `go.monthly_usage` per plan per model | QMATRIX dated memory; PLAN detected plan name | MD, LL and PI publish none | artifact-backed |
| Quota window | OC-D for 5-hour first use, Monday 00:00 UTC weekly and billing-period monthly; the authenticated usage endpoint for current meters (not called here) | USAGE observed consumption | Keeper UI | artifact-backed for rules; measured for local usage |

#### CLIProxyAPI gateway (`cliproxyapi/*`)

| Field | Wins | Report next to it | Cross-check only | Confidence |
| --- | --- | --- | --- | --- |
| Input, output, cache price | The upstream vendor pricing page for the model actually served | PI or OC-M catalog value | MD via the provider extension is a display join, never billing | artifact-backed |
| Context window | CPA `/v1/models?client_version=pi` for the gateway route | Static `/v8/management/routing/model-definitions/:channel`; upstream vendor spec | MD, LL | artifact-backed in #72; not re-read here |
| Max output | CPA catalog for the gateway route | Static model definitions; vendor spec | MD, LL | same |
| Effort levels | CPA catalog for the gateway route | Static `ThinkingSupport`; vendor levels | MD, LL | same; provenance native vs template is unknown |
| Plan allowance | The upstream vendor plan page | CPA credential `plan_type`, `available_in_plans` and service tiers as hints | MD, LL | artifact-backed for vendor page; unknown for gateway |
| Quota window | The upstream vendor documentation for semantics; CPA-Q passive fields for observed signals | Keeper | USAGE logs | artifact-backed for semantics; unknown for normalized quota |

### 1.4 How often each field changes

This is an operating recommendation (`opinion`) unless a source states a fact. The source-declared facts are in the last column.

| Field class | Typical trigger | Recommended refresh | Confidence |
| --- | --- | --- | --- |
| Model identity and effort map | Vendor release or gateway config change | Every run; `catalog.mjs` and `inventory.mjs` are cheap | opinion |
| Input, output, cache price | Vendor price change, tier change, peak window | Every run before a cost decision; never cache a price across a plan change | opinion |
| Context window and max output | Model release, gateway cap, local override | Every run; a route cap can differ from the vendor ceiling | measured (the 500K vs 1.05M case in section 3) |
| Plan allowance | Plan change, vendor announcement | Before any routing or role decision; at least weekly | opinion |
| Quota window semantics | Rare vendor documentation change | Monthly, or when a limit message cannot be explained | opinion |
| Observed quota and usage | Continuous | Per session for `usage.mjs`; live meter when a route is near a limit | opinion |
| Public catalogs (models.dev, LiteLLM) | Continuous upstream edits | Every run as cross-checks only | opinion |

Do not refresh a pricing decision from a catalog alone. A catalog edit is a reason to read the vendor page, not a reason to change a route.

## 2. Refresh procedure

### 2.1 Commands, in order

Run from the installed skill root (the directory containing `SKILL.md` and `scripts/`).

1. Read the registries first: `references/source-index.json`, `references/parameter-index.json`, `references/provider-index.json`.
2. Runtime snapshot (writes a local cache, so run only when a refresh is authorized):

   ```
   node scripts/preflight.mjs --json --refresh
   node scripts/inventory.mjs
   node scripts/inventory.mjs --table
   ```

   Establishes the live Pi listing and role/alias resolution. It does not establish entitlement, inference or quota. `inventory.mjs` prints provider names and model metadata only, never tokens.

3. Public Pi catalog and drift:

   ```
   node scripts/catalog.mjs --json
   node scripts/drift.mjs ~/.pi/agent/models.json
   ```

   `catalog.mjs --json` returns per-provider `cost`, `contextWindow`, `maxTokens` and accepted thinking levels. `drift.mjs` compares a local `models.json` against pi.dev and exits 1 on any drift. On 2026-12-08 it reported `openai-codex/gpt-6.1-sol: contextWindow 272000 -> 500000` and exited 1. Do not call a run drift-free when a provider was skipped or a local thinking map was absent.

4. Gateway catalog, only when a client key is available:

   ```
   node scripts/cliproxyapi-catalog.mjs --url "$CLIPROXYAPI_MODELS_URL" --token-env CLIPROXYAPI_TOKEN --json
   ```

   The token is read from the named environment variable and is never printed. If the variable is absent, record the source as `unavailable` and stop; do not substitute a guess. `--input <redacted.json>` is the offline path for a captured fixture.

5. Plan and quota:

   ```
   node scripts/plan.mjs
   node scripts/quota.mjs --table
   node scripts/usage.mjs --table
   ```

   `plan.mjs` reports plan names only; `unknown` means ask the operator. `quota.mjs --table` attributes roles to billing domains and prints a published ceiling when one exists. `usage.mjs --table` reads local session logs for observed tokens and API-equivalent cost; effort is absent from those logs and must be reported as absent, not inferred.

6. Price cross-check:

   ```
   node scripts/prices.mjs --json
   ```

   It fetches models.dev, LiteLLM and pi.dev, compares them with the local allowance table, and returns `match`, `match (catalog lists peak)`, `local-only`, `DIFF` or `UNKNOWN`. A `DIFF` is a signal to read the vendor page; it is not a decision.

7. Vendor pages, per provider in scope. Read the exact URL and record the retrieval date:

   | Provider | Page | Fields to read | Never proves |
   | --- | --- | --- | --- |
   | OpenAI | https://developers.openai.com/api/docs/models | Model ID, reasoning levels, context, max output, input/output price | Subscription allowance |
   | OpenAI | https://developers.openai.com/api/docs/pricing | Standard, batch, flex, fast, cache read/write, long-context tier | Subscription allowance |
   | OpenAI | https://chatgpt.com/codex/pricing/ | Plan structure, shared allowance, usage ranges | A token quota |
   | OpenAI | https://help.openai.com/en/articles/20001498-how-resets-work-in-codex | Allowance types, reset behaviour | Window anchoring |
   | Anthropic | https://platform.claude.com/docs/en/models/overview | Model ID, context, max output, thinking, default effort | Subscription allowance |
   | Anthropic | https://www.anthropic.com/pricing | Per-model prices, cache, plan comparison | Token quota |
   | Anthropic | https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work | 5-hour and weekly semantics | Per-effort multiplier |
   | Google | https://ai.google.dev/gemini-api/docs/models | Context, max output, modalities | Plan allowance |
   | Google | https://ai.google.dev/gemini-api/docs/pricing | Input, output, caching, free tier | Plan allowance |
   | Google | https://aistudio.google.com/docs/thinking | Thinking levels and defaults per model | What the gateway exposes |
   | Google | https://antigravity.google/docs/plans/ | 5-hour refresh, weekly limit, work-based consumption, credits | Token numbers or anchoring |
   | OpenCode | https://opencode.ai/docs/console/go/ | Plan prices, 5h/week/month percentages and reset rules, estimate caveat | Per-effort multiplier |
   | OpenCode | https://opencode.ai/inference/go/v1/models | Context, output, input/output/cache price, peak multiplier, effort, per-plan monthly USD | Entitlement or remaining quota |
   | Pi | https://pi.dev/api/models/providers/openai-codex (and `anthropic`, `google`, `opencode-go`) | Route cost, context, max output, thinking map | Vendor billing or entitlement |
   | All | https://models.dev/api.json | Cross-check cost and limits | Anything decisive |
   | All | https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | Cross-check per-token cost and max tokens | Anything decisive |

8. Reconcile and write the refresh record (section 4). Update `references/model-observations.json` only where a real measurement was read, and regenerate tables with `node scripts/matrix.mjs --table --aliases` if the record feeds a matrix. This ticket wrote no other file.

### 2.2 Where only a page exists

- Subscription allowance numbers for OpenAI, Anthropic and Google: only the plan pages and help articles exist. Read them, quote the window names, and write `UNKNOWN` for any number they do not state.
- Current remaining quota for OpenAI, Anthropic and Google: only the vendor usage screens or dashboard exist. Mark `UNKNOWN` in an automated record and name the manual lookup.
- Antigravity window anchoring: only the plans page exists and it does not state an anchor. Record `UNKNOWN`.
- Codex 5-hour anchoring: the official pages state the allowance types but not the anchor. Community trackers are `snippet-only` leads, not evidence.
- CLIProxyAPI normalized quota: only a plugin-dependent endpoint exists and no provider was registered in this deployment. Record `UNKNOWN`, not zero.
- If a page is unreachable, record the HTTP status or timeout text, mark the source `unavailable`, and do not fill the field from memory or a search snippet.

## 3. Disagreement rule

When two sources disagree for the same field:

1. Check the scope first. Different model ID, version, route, tier, peak window or harness means the lower source is out of scope. Reject it for this question; do not average it in.
2. Apply the field-class rule below.
3. Record both values in the refresh record with their source IDs.
4. Mark the field `disputed` when two primary sources disagree and neither can be rejected by scope. Do not rank or recommend from a disputed field until it is explained or reproduced.
5. Never turn a disagreement into a slightly lower score. A contradiction is a state, not a penalty.

| Field class | Rule |
| --- | --- |
| Model identity | Live Pi listing wins over every catalog (#76). If a model appears only in a catalog, it is `catalog-listed`, not `Pi-listed`. |
| Price | Vendor pricing page wins over Pi, models.dev and LiteLLM. If Pi shows a different cost, report both: Pi's value is what the route displays, the vendor value is what the account is billed. Never compare across tiers (standard vs batch vs flex vs fast; peak vs off-peak; below vs above a long-context threshold). Label the tier next to every number. |
| Context window, max output | Runtime shape wins for the route: PIM or PI for a native route, CPA for a gateway route. The vendor value is the model ceiling and is reported next to it when higher. A route cap is a real cap, not a vendor error. If local `models.json` disagrees with pi.dev, pi.dev is upstream and the local override is what the runtime loads until reconciled: record the drift and keep the exit code 1. |
| Effort levels | Runtime catalog wins for what is selectable. Vendor levels are native support evidence. A runtime level absent from the vendor page is `runtime-mapped`, not vendor-supported. A vendor level absent from the runtime is documented but not selectable. |
| Plan allowance | Vendor plan page wins over every local file. If `plan-allowances.json` differs, it is stale memory: report the difference and do not edit the memory in a read-only refresh. Never convert a dollar allowance to tokens without the vendor's own formula; if there is one, label the result `estimated`. |
| Quota window | Vendor documentation wins for window semantics; the live meter wins for current remaining. They answer different questions and are not in conflict. If anchoring is unpublished, `UNKNOWN`. Never infer a window from a cooldown timestamp. |
| Observed usage | Local session logs are `measured` for what this host consumed. They do not establish a plan's allowance and they do not record effort. |

Worked examples from 2026-12-08:

- `gpt-6.2-sol` context: pi.dev 500,000; OpenAI models page 1,050,000; models.dev 1,050,000; LiteLLM `max_input_tokens` 922,000. Resolution: the route value is 500,000 (`measured`), the vendor ceiling is 1,050,000 (`artifact-backed`), and LiteLLM's 922,000 is an input cap with different semantics. Record `route-capped`, not `disputed`.
- `gpt-6.2-sol` input/output price: pi.dev 2/10, OpenAI pricing 2/10, models.dev 2/10, LiteLLM 2/10 per million. Agreement. The 272K tier doubles input to 4 and output to 15, so a tier-1 comparison would be wrong.
- Anthropic `claude-fable-5` vs `claude-fable-5-2`: pi.dev lists both, at 10/50 and 8/40; the Anthropic pricing page quotes the current 5.2 at 8/40. Resolution: exact model ID matching, not averaging.
- Codex context for `gpt-6.1-sol` in the local `models.json` 272,000 vs pi.dev 500,000: drift, exit 1. The local file is stale; no silent choice.

## 4. Refresh record schema

A refresh is auditable only if this record exists and is complete. It is data, not prose; keep it next to the dated report.

```json
{
  "schema": "pi-model-fit/refresh-record@1",
  "ticket": "darkrei08/pi-model-fit#89",
  "startedAt": "2026-12-08T14:54:48Z",
  "finishedAt": "2026-12-08T15:20:00Z",
  "scope": {
    "providers": ["openai-codex", "anthropic", "google-antigravity", "opencode-go", "cliproxyapi"],
    "routes": ["exact/provider/model:effort"],
    "fields": ["inputPrice", "outputPrice", "cachePrice", "contextWindow", "maxOutput", "effortLevels", "planAllowance", "quotaWindow"]
  },
  "environment": {
    "host": "local",
    "piVersion": "reported by pi --version or UNKNOWN",
    "gatewayVersion": "reported by the running image or UNKNOWN",
    "credentialUsed": false,
    "inferenceRun": false,
    "quotaExperimentRun": false
  },
  "commands": [
    { "cmd": "node scripts/catalog.mjs --json", "exitCode": 0, "summary": "4 providers listed" },
    { "cmd": "node scripts/inventory.mjs --table", "exitCode": 0, "summary": "21 roles resolved" },
    { "cmd": "node scripts/drift.mjs ~/.pi/agent/models.json", "exitCode": 1, "summary": "1 drift: openai-codex/gpt-6.1-sol context 272000 -> 500000" }
  ],
  "sources": [
    {
      "id": "OAI-M",
      "url": "https://developers.openai.com/api/docs/models",
      "kind": "vendor-capability",
      "retrievedAt": "2026-12-08T14:55:00Z",
      "httpStatus": 200,
      "status": "ok",
      "confidence": "artifact-backed",
      "error": null
    },
    {
      "id": "CPA",
      "url": "http://127.0.0.1:8317/v1/models?client_version=pi",
      "kind": "gateway-runtime",
      "retrievedAt": null,
      "httpStatus": null,
      "status": "unavailable",
      "confidence": "artifact-backed",
      "error": "no client key provided; not called"
    }
  ],
  "fields": [
    {
      "route": "openai-codex/gpt-6.2-sol",
      "field": "contextWindow",
      "previous": 500000,
      "current": 500000,
      "primarySource": "PI-OAI",
      "reported": [
        { "source": "OAI-M", "value": 1050000, "reason": "model ceiling, not route cap" },
        { "source": "MD", "value": 1050000, "reason": "catalog copy of the ceiling" },
        { "source": "LL", "value": 922000, "reason": "max_input_tokens, different semantics" }
      ],
      "state": "route-capped",
      "confidence": "measured",
      "note": "route value wins for recommendations; vendor ceiling is reported"
    }
  ],
  "disagreements": [
    {
      "route": "openai-codex/gpt-6.1-sol",
      "field": "contextWindow",
      "values": [
        { "source": "LOCAL", "value": 272000 },
        { "source": "PI-OAI", "value": 500000 }
      ],
      "state": "drift",
      "resolution": "local override is stale; pi.dev is upstream; exit code 1 retained"
    }
  ],
  "unpublishedFields": [
    "openai-codex plan token quota",
    "anthropic plan token quota",
    "google-antigravity plan token quota",
    "antigravity 5-hour window anchor",
    "codex 5-hour window anchor"
  ],
  "unavailableSources": [
    { "id": "CPA", "url": "http://127.0.0.1:8317/v1/models?client_version=pi", "failure": "no credential used" }
  ],
  "exitState": "complete-with-unknowns",
  "notes": "No credential, no inference, no quota experiment."
}
```

Allowed `state` values for a field: `agree`, `changed`, `route-capped`, `runtime-mapped`, `disputed`, `contradicted`, `unknown`.
Allowed `status` values for a source: `ok`, `unavailable`, `partial`, `skipped`.
Allowed `exitState` values:

| Exit state | Criteria |
| --- | --- |
| `complete` | Every required source was read, every changed field has a primary source, no field is `disputed`, and no unavailable source affects a claim. |
| `complete-with-unknowns` | Every required source was read, but some fields are `unknown`; each is listed in `unpublishedFields` or `notes`. No value was invented. |
| `incomplete` | A required source is `unavailable`, `partial` or `skipped`, or drift is unresolved, or a disagreement has no recorded state. No completeness claim may be made. |
| `failed` | A command crashed, the record is malformed, or a primary source contradicted another primary source without being recorded. |

A refresh is auditable when: every source row has a URL, retrieval timestamp and HTTP status; every field row has a primary source and every cross-check value; every change has previous and current values; every unavailable source is named with its failure mode; the commands and exit codes are recorded; no credential or token appears anywhere; and the exit state follows the table above. A run that skipped a provider or left drift unresolved cannot be `complete`.

## 5. Fields that NO source publishes

These stay `UNKNOWN` or `estimated`. They must never acquire a number from arithmetic on an API price.

1. **Exact token quota for the OpenAI Codex plan.** OAI-C publishes usage ranges per model, OAI-R publishes allowance types; neither publishes a token number. (artifact-backed)
2. **Exact token quota for Anthropic subscription plans.** AN-P compares plan features and credits, AN-L explains the windows; no token number is stated. (artifact-backed)
3. **Exact token quota for Google Antigravity plans.** AG-P describes work-based quotas and 5-hour refresh; no token or request number is stated. (artifact-backed)
4. **Five-hour window anchoring for Antigravity.** AG-P says the quota is refreshed every five hours but not whether that is first use, a fixed clock or rolling. (artifact-backed that it is absent)
5. **Five-hour window anchoring for Codex.** OAI-R names the 5-hour allowance but not its anchor; community trackers are snippet-only. (artifact-backed that it is absent)
6. **Per-model or per-effort quota multipliers.** Anthropic and Google say effort or task complexity consumes more; none publishes a formula. OpenCode publishes request estimates, not an effort multiplier. (artifact-backed)
7. **Whether unused allowance carries over.** No source states accumulation; Anthropic and OpenCode describe full resets. Treat carry-over as not published and not assumed. (artifact-backed)
8. **Per-model share of an opaque plan allowance.** Only OpenCode publishes `go.monthly_usage` per model. Codex, Anthropic and Antigravity do not. (artifact-backed)
9. **Monthly allowance for zero-price OpenCode routes.** OC-M returns `go.monthly_usage: null` for the zero-price entries it lists; $0 price is not an unlimited quota. (measured)
10. **Normalized remaining quota through CLIProxyAPI.** Quota is plugin-dependent; no provider was registered in this deployment, and passive signals cover only claude, codex and devin. (artifact-backed in #72)
11. **Per-route price in the CLIProxyAPI catalog.** The gateway catalog carries no price; the provider extension joins models.dev for display. (artifact-backed)
12. **Billing mode in CLIProxyAPI.** No normalized subscription vs API vs pay-as-you-go field exists; only hints such as `account_type`, `plan_type`, service tiers and `available_in_plans`. (artifact-backed)
13. **Provenance of gateway effort levels.** The catalog cannot say whether a level is native upstream support, an explicit gateway `ThinkingSupport` override, or a template default. (artifact-backed)
14. **Reasoning translation and clamping per route.** No endpoint reports whether a route clamps, maps or drops an effort value; only source and tests do. (artifact-backed)
15. **Credits-to-tokens conversion.** Vendors sell credits but publish no conversion formula to tokens. (artifact-backed)
16. **Time-of-day price windows outside OpenCode Go.** No time window was found on the fetched OpenAI, Anthropic or Google pricing pages; OpenCode publishes peak multipliers in OC-M. (measured on the fetched pages, does not prove absence elsewhere)
17. **Whether weekly exhaustion blocks the 5-hour refresh.** Antigravity's wording suggests it, Claude keeps the session limit separate, Codex is not stated. (artifact-backed for the uncertainty)
18. **Concurrency limits per plan.** Not published on the pages read. (artifact-backed that it is absent)

## Sources

All retrieved 2026-12-08 unless a prior access date is named.

| Source | URL | Type | Confidence |
| --- | --- | --- | --- |
| Pi.dev provider catalogs | https://pi.dev/api/models/providers/openai-codex, https://pi.dev/api/models/providers/anthropic, https://pi.dev/api/models/providers/google, https://pi.dev/api/models/providers/opencode-go | official Pi catalog | artifact-backed |
| OpenAI API models | https://developers.openai.com/api/docs/models | official | artifact-backed |
| OpenAI API pricing | https://developers.openai.com/api/docs/pricing | official | artifact-backed |
| OpenAI Codex pricing | https://chatgpt.com/codex/pricing/ | official | artifact-backed |
| OpenAI Codex resets | https://help.openai.com/en/articles/20001498-how-resets-work-in-codex | official help | artifact-backed |
| Anthropic models | https://platform.claude.com/docs/en/models/overview | official | artifact-backed |
| Anthropic pricing | https://www.anthropic.com/pricing | official | artifact-backed |
| Anthropic usage limits | https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work | official help | artifact-backed |
| Gemini models | https://ai.google.dev/gemini-api/docs/models | official | artifact-backed |
| Gemini pricing | https://ai.google.dev/gemini-api/docs/pricing | official | artifact-backed |
| Gemini thinking | https://aistudio.google.com/docs/thinking | official | artifact-backed |
| Antigravity plans | https://antigravity.google/docs/plans/ | official | artifact-backed |
| OpenCode Go | https://opencode.ai/docs/console/go/ | official | artifact-backed |
| OpenCode Go models | https://opencode.ai/inference/go/v1/models | official API | artifact-backed |
| models.dev | https://models.dev/api.json | catalog cross-check | artifact-backed fetch, never decisive |
| LiteLLM price map | https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | catalog cross-check | artifact-backed fetch, never decisive |
| CLIProxyAPI management docs | https://github.com/router-for-me/CLIProxyAPI/blob/main/docs/management-api-v8.md | gateway | artifact-backed in #72 |
| CLIProxyAPI surfaces | `references/research/2026-12-08-cliproxyapi-surfaces.md` (#72) | prior artifact | artifact-backed |
| Quota window semantics | `references/research/2026-12-08-quota-window-semantics.md` (#79) | prior artifact | artifact-backed |
| Evidence confidence | `references/research/2026-12-08-evidence-confidence.md` (#83) | prior artifact | artifact-backed |
