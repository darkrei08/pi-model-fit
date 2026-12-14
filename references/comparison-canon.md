# Comparison Canon

This file is a skill reference, not the repository domain documentation: a project glossary or ADR set belongs in `GLOSSARY.md` and `docs/adr/` per the repository rules, and this file does not replace them.

The one table a human reads before changing a route. Every cell is either a value with a source or `UNKNOWN`; an empty cell is a bug.

Machine-readable inputs: [`plan-allowances.json`](plan-allowances.json) (billing, quotas, prices), [`model-observations.json`](model-observations.json) (speed, capability). Generated views: `node scripts/matrix.mjs --table` (per role), `node scripts/quota.mjs --table` (per domain), `node scripts/prices.mjs` (price drift against public catalogs).

## 1. Canonical parameters

Fill every parameter. A recommendation is not comparable until every row has the same columns.

| # | Parameter | Source of truth | Unknown looks like |
|---|---|---|---|
| 1 | Pi route `provider/model` | `pi --list-models` | route not listed: unusable |
| 2 | Effort level | alias resolution (`settings.json`) | effort absent from the route |
| 3 | Billing domain | `scripts/quota.mjs` attribution | `unknown` |
| 4 | Plan that pays | `scripts/plan.mjs`, vendor plan pages | `UNKNOWN` |
| 5 | 5-hour window | vendor plan page | `not published` |
| 6 | Weekly window | vendor plan page | `not published` |
| 7 | Monthly allowance | vendor plan page (USD for OpenCode Go) | `not published` |
| 8 | Vendor request estimate | vendor plan page | `UNKNOWN` |
| 9 | Price per 1M in / out | vendor pricing + `scripts/prices.mjs` | `local-only` |
| 10 | Cached read / write price | vendor pricing | `UNKNOWN` |
| 11 | Peak / off-peak variant | vendor plan page | none published |
| 12 | Context window | `pi --list-models` | — |
| 13 | Max output tokens | `pi --list-models` | — |
| 14 | Accepted effort levels | `scripts/catalog.mjs --json` | `UNKNOWN` |
| 15 | Decode tokens/s per effort | `model-observations.json` | `—` |
| 16 | Time to first **answer** token per effort | `model-observations.json` | `—` |
| 17 | Coding index / Terminal-Bench / Vibe Code | `model-observations.json` | `—` |
| 18 | Intelligence index | `model-observations.json` | `—` |
| 19 | Evidence state | this table, per route | `UNVERIFIED` |
| 20 | Source URL + access date + confidence | both JSON files | — |
| 21 | Data retention / training use | vendor privacy table | `UNKNOWN` |

Evidence state keeps the four gates separate: `Pi-listed` (in the local catalog), `entitled` (the account may use it), `inference-verified` (a request succeeded), `quota-verified` (the ceiling is known and current). A row may be Pi-listed and still be unusable, and that is what the state string is for.

## 2. Snapshot 2026-10-31

One row per model, split across three tables so every parameter listed above appears somewhere. Speed and capability from Artificial Analysis and LLMBenchmark (accessed 2026-10-31); accepted effort levels from `scripts/catalog.mjs --json`; quotas, prices and retention from the vendor plan pages.

**2a. Routing and capability**

| Model | Pi route | Effort levels accepted | Domain / plan | Context | Max out | Decode t/s | TTFT answer (s) | Coding | Intel. |
|---|---|---|---|---|---|---|---|---|---|
| `deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | low, high, max | opencode-go / Go | 1M | 384K | 182 (high), 256 (off) | UNKNOWN (no measurement read) | 56.6 | UNKNOWN |
| `gpt-6-luna` | `cliproxyapi/gpt-6-luna` | off, low, medium, high, xhigh, max | openai-codex / Plus | 272K | 128K | 121 (high), 118 (max) | 11.6 (high), 97.7 (max) | TB4 13% | 28 |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | UNKNOWN (not read from the catalog) | openai-codex / Plus | 272K | 128K | 99 (high), 114 (max) | 9.0 (high), 100.9 (max) | TB4 44% | UNKNOWN |
| `gpt-6.1-sol` | `cliproxyapi/gpt-6.1-sol` | UNKNOWN (not read from the catalog) | openai-codex / Plus | 500K | 128K | 79 (max) | 315 (max) | UNKNOWN | 55 |
| `gpt-5.6-luna` | `cliproxyapi/gpt-5.6-luna` | UNKNOWN (not read from the catalog) | openai-codex / Plus | 272K | 128K | 125 | 120 (max) | 75 (older index) | 37 |
| `gemini-3.8-flash-tiered` | `cliproxyapi/gemini-3.8-flash-tiered` | low, medium, high | google-antigravity / UNKNOWN (per-account) | 1M | 65.5K | 120 | UNKNOWN | UNKNOWN | 41 or 59 (disputed) |
| `gemini-3.5-flash-lite` | `cliproxyapi/gemini-3.5-flash-lite` | UNKNOWN (not read from the catalog) | google-antigravity / UNKNOWN | 1M | 65.5K | UNKNOWN | 6.6 | UNKNOWN | 12 |
| `kimi-k3.1-pro` | `opencode-go/kimi-k3.1-pro` | UNKNOWN (not read from the catalog) | opencode-go / Go | 1M | 131K | 31 | 3.3 | UNKNOWN | 46 |
| `grok-4.7` | `opencode-go/grok-4.7` | UNKNOWN (not read from the catalog) | opencode-go / Go | 500K | UNKNOWN (vendor max output undocumented; 500K is context) | 78 | 32.6 | UNKNOWN | 35 |

**2b. Cost and allowance**

| Model | Price in/out per 1M | Cached read / write | Peak variant | Monthly allowance | Windows | Vendor request estimate |
|---|---|---|---|---|---|---|
| `deepseek-v4.1-flash` | $0.15/$0.60 | $0.003 / UNKNOWN | $0.30/$1.20, 01-04 and 06-10 UTC weekdays | $100 | 5h $20 / wk $50 / mo $100 | 216,670 |
| `gpt-6-luna` | $0.10/$0.50 up to 272K | $0.01 / $0.125 | $0.20/$0.75 above 272K | UNKNOWN | 5h + week | UNKNOWN |
| `gpt-6-sol` | API list $2.00/$10.00 (cache hit $0.20); Codex plan cost opaque | UNKNOWN | none published | UNKNOWN | 5h + week | UNKNOWN |
| `gpt-6.1-sol` | UNKNOWN (Codex plan, opaque) | UNKNOWN | none published | UNKNOWN | 5h + week | UNKNOWN |
| `gpt-5.6-luna` | $0.20/$1.20 up to 272K | $0.02 / $0.25 | $0.40/$1.80 above 272K | UNKNOWN | 5h + week | UNKNOWN |
| `gemini-3.8-flash-tiered` | UNKNOWN (gateway catalog $0.75/$3.75; plan cost opaque) | $0.075 / UNKNOWN | none published | UNKNOWN | 5h + week (Pro/Ultra) | UNKNOWN |
| `gemini-3.5-flash-lite` | UNKNOWN (gateway catalog $0.30/$2.50) | UNKNOWN | none published | UNKNOWN | 5h + week | UNKNOWN |
| `kimi-k3.1-pro` | $2.00/$10.00 | $0.20 / $2.00 | none published | $15 | 5h $3 / wk $7.50 | 735 |
| `grok-4.7` | $2.00/$6.00 up to 200K | $0.50 / UNKNOWN | $4.00/$12.00 above 200K | $15 | 5h $3 / wk $7.50 | 845 |

**2c. Privacy and evidence**

| Model | Retention / training use | Evidence state | Confidence |
|---|---|---|---|
| `deepseek-v4.1-flash` | 0 days, ZDR renewed monthly through 2026-11-30 | Pi-listed, inference-verified locally, quota priced not verified | measured |
| `gpt-6-luna` | 30 days abuse-monitoring logs | Pi-listed, inference-verified locally, entitlement and quota UNVERIFIED | measured; coding index 57.4 is from an older index, current Intelligence Index is 28 |
| `gpt-6-sol` | 30 days abuse-monitoring (OpenAI policy) | Pi-listed, inference-verified locally, quota UNVERIFIED | measured speed and Terminal-Bench 4 |
| `gpt-6.1-sol` | 30 days abuse-monitoring (OpenAI policy) | Pi-listed, no local dispatch recorded, quota UNVERIFIED | measured speed |
| `gpt-5.6-luna` | 30 days abuse-monitoring | Pi-listed, inference-verified locally, quota UNVERIFIED | index version differs |
| `gemini-3.8-flash-tiered` | 0 days (Antigravity terms) | Pi-listed, inference-verified locally, quota UNVERIFIED | disputed |
| `gemini-3.5-flash-lite` | UNKNOWN (plan page not read per model) | Pi-listed, inference-verified locally, quota UNVERIFIED | measured latency |
| `kimi-k3.1-pro` | 0 days | Pi-listed, no local dispatch recorded, quota UNVERIFIED | measured |
| `grok-4.7` | 30 days | Pi-listed, no local dispatch recorded, quota UNVERIFIED | measured |

Rows that matter for the decision: DeepSeek is the only route with a published, computable ceiling and a coding score within 1 point of the best; Gemini is the only 1M-context route that costs nothing per token but its intelligence score is unresolved; Codex routes reason best, and every one of them competes for the same single account's 5-hour window.

## 3. Decision record per role and alias

One line per assignment: what runs, why, what the evidence actually proves, and what would overturn it. `alias` rows resolve through `settings.json` exactly like role rows, so both are listed. **Evidence state** keeps the four gates separate and never promotes one to another: a local dispatch that succeeded proves `inference-verified` only, while entitlement and quota remain `UNVERIFIED` until the vendor states them.

| Target | Route:effort (suffix unless effort embedded) | Evidence state | Why | Overturned by |
|---|---|---|---|---|
| `developer`, `tests-expert` | `opencode-go/deepseek-v4.1-flash:high` | Pi-listed; direct-provider bounded live probe OK 2026-11-21; entitlement and published quota UNVERIFIED | The 32K output floor decides this row: the direct provider exposes 384K max output while the `cliproxyapi/go/*` gateway exposes 16.4K, so long-output authoring and test writing keep their headroom | direct-route failure or a user-authorized policy change |
| `architect`, `data-engineer`, `debugger`, `qa`, `product-designer`, `visual-designer` | `cliproxyapi/go/deepseek-v4.1-flash:high` | Pi-listed; inference-verified 2026-11-21 in 1.2-1.6 s; entitlement UNKNOWN; quota priced on OpenCode Go | Authoring and design now use the verified free Flash route on the $10 Go plan instead of the antigravity-saturated Claude route | gateway failure or a user-authorized policy change |
| `researcher`, `market-researcher`, `marketing-strategist`, `release`, `sre`, `verifier` | `cliproxyapi/go/deepseek-v4.1-flash:high` | Pi-listed; inference-verified 2026-11-21; entitlement UNKNOWN; quota priced on OpenCode Go | Research and operational work on the same published-ceiling domain at high effort | gateway failure or a user-authorized policy change |
| `security`, `oracle`, `reviewer` | `cliproxyapi/gemini-3.8-flash-high` | USER-CONFIRMED route, not measured: two bounded live probes of the previous control route timed out; inference and quota UNVERIFIED; entitlement UNVERIFIED; 65.5K max output clears the 32K floor; effort `high` is part of the model id, so no `:effort` suffix is appended | Control roles must sit on a different provider domain from the authoring routes. The user explicitly confirmed this opposite-provider Gemini route after the two probe timeouts, and expects upcoming direct CLI/Gemini account models to become usable through CLIProxyAPI subscriptions, so the gateway route is intentionally retained; the row records a decision, not a measurement | the user confirming another control route, or a measured failure on this one |
| `companion`, `summarizer`, `technical-writer` | `cliproxyapi/go/deepseek-v4.1-flash:low` | Pi-listed; inference-verified 2026-11-21 in ~1.3 s; entitlement UNKNOWN | Low-effort summary and writing on the same free route | gateway failure or a user-authorized policy change |
| `scout` | `cliproxyapi/deepseek-v4.1-flash:high` | Pi-listed; inference-verified 2026-11-21; entitlement UNKNOWN; quota priced on OpenCode Go | High-throughput scouting route, unchanged | verified gateway evidence or a user-authorized policy change |
| aliases | Role-named aliases only; no native/provider-family compatibility aliases | Configuration-only evidence | Alias names describe workflow roles, not provider families | explicit policy change |

Risk recorded 2026-11-21, revised after the same-day control-route decision: the 32K output floor no longer binds the long-output roles. `developer` and `tests-expert` now use the direct `opencode-go/deepseek-v4.1-flash` route (384K max output, bounded live probe OK) instead of the `cliproxyapi/go/*` gateway (16.4K), and `reviewer` uses `cliproxyapi/gemini-3.8-flash-high` (65.5K max output). This rewrite follows the explicit user instruction to prefer OpenCode Go free/DeepSeek routes for authoring. What remains open is evidence, not a floor violation: the Gemini control route is user-confirmed, not measured, because two bounded live probes timed out, so its entitlement and quota stay `UNVERIFIED`; every other `cliproxyapi/go/*` role keeps the 16.4K ceiling and must not be given long-output work there. No silent substitution is authorized.

### 3a. Subscription-aware decisions 2026-11-22 (historical)

Historical record as of 2026-11-22, recorded after the full fit run (`/tmp/fit-run`, gateway sync `references/gateway-sync/2026-11-22/`). These are decisions, not an applied configuration: `scripts/quota.mjs` on 2026-11-22 still reads the live matrix as `cliproxyapi/go/deepseek-v4.1-flash` for every authoring, design and operations role, `cliproxyapi/deepseek-v4.1-flash` for `scout`, and `cliproxyapi/gemini-3.8-flash-high` for `reviewer`, `oracle` and `security`. Applying them was a separate work unit; see §9 for current assignments.

| Target | Route:effort (suffix unless effort embedded) | Evidence state | Why | Overturned by |
|---|---|---|---|---|
| `developer`, `tests-expert`, `scout`, high-frequency authoring | `opencode-go/deepseek-v4.1-flash:high` | Pi-listed; 384K output; bounded live probe OK 2026-11-21; entitlement UNKNOWN; quota priced not verified | 384K output clears the 32K floor with the largest headroom of any paid route, and the published model allowance is $100/month = $50/week (5h $20) which the whole domain has drawn down by $0.71 in the last week | a measured failure, a route retirement, or a user-authorized policy change |
| `architect`, `debugger`, `release`, `sre` | `opencode-go/deepseek-v4-pro:high` | Pi-listed; 384K output; entitlement UNKNOWN; quota priced not verified | Deep reasoning on the same billing domain at $15/month = $7.50/week, so it does not compete for the Flash ceiling; Artificial Analysis v5 reports 23 at max and 21 at high, quoted from the 2026-11-21 capture | quality regression against Flash on a task-matched measurement, or allowance exhaustion |
| `reviewer`, `oracle`, `security`, `verifier` | `cliproxyapi/gemini-3.8-flash-high` | USER-CONFIRMED, not measured; two bounded live probes timed out 2026-11-21; entitlement and quota UNVERIFIED; 65.5K output | Control roles stay on the opposite provider domain; effort is part of the model id so no `:effort` suffix is appended. `verifier` joins this group under the same rule | a measured Gemini control route, or a user-confirmed replacement |
| Free fallbacks | `opencode-go/beam-free`, `hy4-flash`, `iceman-contributor-free`, `longcat-2.5-free` | catalog-listed and Pi-listed only; entitlement, inference and quota UNKNOWN | $0 routes with 1M/131K, 1M/65K, 262K/131K and 1M/262K; used only as HA fallbacks, never as automatic primaries, because a $0 route with no published monthly figure has an UNVERIFIED ceiling | any of them passing a bounded live probe and publishing a window |

### 3b. Rollbacks 2026-11-22

| Model | Rollback | Evidence | Limit of the claim |
|---|---|---|---|
| `gemini-4-argon` | keep `gemini-3.8-flash-high` for control roles; do not promote Argon | No measured coding win for Argon: Artificial Analysis 2026-11-19 gives Argon 50 at high and 48 at medium, while Gemini 3.8 Flash carries 41 with a disputed 59 in its release analysis. Forum feedback (2026-10-16 to 2026-11-05) calls Argon only about 1.2x 3.8 Flash with underwhelming coding. Argon also doubles from $2/$10 to $4/$20 on 2026-12-01 | Feedback is WEAK; the 3.8 Flash intelligence cell is disputed, so this is a no-regression choice, not a proven downgrade |
| `gpt-6.2-sol` | prefer `gpt-6.1-sol` for contested coding work | openai/codex issue 62195 (2026-11-18, labels `bug` and `model-behavior`) reports a task regression against 6.1; the eesel review of the same date reports the Coding Agent Index 3 points below 6.1 and SWE-Atlas-QnA -14, while cost and time improved | No current role uses 6.2, so this is canon guidance only. The comparative figures are secondary and were not entered as canon scores |
| `claude-opus-5-5` | none | Reddit reports of degradation around 2026-11-16 are contested and unacknowledged | WEAK, excluded from any decision |

Quota status after the 2026-11-22 refresh: OpenCode Go remains the only domain with a published dollar ceiling per model ($100/month for Flash, $15/month for V4 Pro, windows 5h 20% / week 50% / month 100%). Codex Plus, Anthropic and Google Antigravity publish no token quota, so every weekly cell for them stays `UNVERIFIED`; `/billing` on the gateway reports gateway spend, not upstream subscription quota, and `/models/accessible` proves caller-scoped routing permission only. Observed usage is not allowance: the domain aggregate $0.71/$57.50 for the week sums per-model ceilings and is not a plan-level quota.

### 3c. Open items 2026-11-22

- Remaining live allowance for every opaque plan, and any upstream weekly quota for Codex Plus, Anthropic and Google Antigravity: `UNVERIFIED`, not published.
- Entitlement, inference and quota of `beam-free`, `hy4-flash`, `iceman-contributor-free` and `longcat-2.5-free`: catalog-listed only, `NOT RUN`.
- Control-route measurement: two bounded probes of `cliproxyapi/gemini-3.8-flash-high` timed out on 2026-11-21 and were not retried; the route stays user-confirmed, not measured.
- Whether the GPT-6.2 and Gemini 4 Argon feedback survives a task-matched measurement; until then it drives no numeric cell.
- Configuration application of 3a (historical as of 2026-11-22): the pre-application live matrix still routed authoring and operations work through `cliproxyapi/go/*`, so the 16.4K output ceiling applied there; see §9 for current assignments.

### 3d. Applied control-route substitution 2026-11-24

Human authorization: "Implementa anche route". The control roles moved from `cliproxyapi/gemini-3.8-flash-high` to `cliproxyapi/gemini-4-hydrogen-xhigh`. Effort is embedded in the model id; no `:effort` suffix is appended. `gemini-3.8-flash-high` remains a dated fallback only until 2026-11-30. DeepSeek routes and all other role assignments are unchanged.

| Target | Route:effort (suffix unless effort embedded) | Evidence state | Why | Overturned by |
|---|---|---|---|---|
| reviewer, oracle, security, verifier | `cliproxyapi/gemini-4-hydrogen-xhigh` | Pi-listed 2026-11-24; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN; 65.5K output | Only Gemini 4 route present in the live gateway catalog and Pi list; Antigravity removes Gemini 3.8 Flash on 2026-11-30 | measured failure or user-authorized replacement |

Application surfaces: live `/root/.pi/agent/pi-ext-roles/settings.json`, live `/root/.pi/agent/settings.json` enabledModels, live `/root/.pi/agent/ha.json` reviewer primary, and dotenv canonical mirrors. Dotenv commit: `141b06e`.

## 4. How the table stays true

The snapshot is a reading, not a source. Refresh it only through the research stack defined in [`research-toolchain.md`](research-toolchain.md), and only with the interactive comparison pages read in their real state: set the vendor's own filters, pick the same effort level on both sides, expand the same columns, then record the filter state next to the numbers. A comparison captured from a default page view is not comparable with one captured from a filtered view, and both must say which they were.

Every refresh ends with: the dated table in this file (or a `reports/<date>-comparison.md` when the day's read matters more than the canon), `model-observations.json` updated, and `matrix --table` regenerated. A parameter that could not be read stays `UNKNOWN` and is listed in the report's open items.

## 5. Research log

Each entry records how a number was obtained, because the same page read two ways is not the same evidence.

| Date | Source | Layer used | State captured | What changed |
|---|---|---|---|---|
| 2026-10-31 | Artificial Analysis, Sol vs Luna comparison | BrowserOS Neo (Firecrawl scrape failed on this page: internal error; `firecrawl_interact` unavailable without database auth) | Max effort on both sides, default page view, no filters changed | GPT-6 Luna: Intelligence Index **28**, Terminal-Bench 4.0 **13%**, TTFT-answer at Max **97.7 s**. GPT-6 Sol: Terminal-Bench 4.0 **44%**, HLE-Diamond 45%, list $2.00/$10.00. Luna's standalone coding score of 57.4 comes from an older index and is not comparable with 28. |

The consequence is not cosmetic: on the only agentic benchmark both models share, Sol is more than three times Luna. Luna stays the cheap route; Sol is the route for review and terminal work when the Codex window allows it.


## 6. Refresh ledger 2026-11-19

This refresh covers every current role/alias model and every catalog row flagged NEW by `scripts/catalog.mjs`. Catalog metadata is not entitlement. Gateway routes use gateway limits and billing boundaries; direct provider rows remain catalog-only when native Pi preflight is unavailable. Every unknown below names the missing proof.

**6a. Routing and capability (all cells are populated):**

| Model | Pi route | Effort levels | Billing / plan | Context | Max out | Decode / TTFT | Coding / intelligence | Evidence state | Sources / access |
|---|---|---|---|---:|---:|---|---|---|---|
| `claude-fable-5-2` | `anthropic/claude-fable-5-2` | xhigh, max | anthropic / UNKNOWN (opaque) | 1000K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://platform.claude.com/docs/en/models/overview; https://pi.dev/api/models/providers/anthropic; independent: UNVERIFIED (no task-matched measurement read) |
| `claude-haiku-5-5` | `anthropic/claude-haiku-5-5` | low, medium, high, xhigh, max | anthropic / UNKNOWN (opaque) | 1000K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://platform.claude.com/docs/en/models/overview; https://pi.dev/api/models/providers/anthropic; independent: UNVERIFIED (no task-matched measurement read) |
| `claude-opus-4-6-thinking` | `cliproxyapi/claude-opus-4-6-thinking` | UNKNOWN (catalog map empty) | anthropic / UNKNOWN (opaque) | 200K | 64K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://platform.claude.com/docs/en/models/overview; https://pi.dev/api/models/providers/anthropic; independent: UNVERIFIED (no task-matched measurement read) |
| `claude-sonnet-4-6` | `cliproxyapi/claude-sonnet-4-6` | UNKNOWN (catalog map empty) | anthropic / UNKNOWN (opaque) | 200K | 64K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://platform.claude.com/docs/en/models/overview; https://pi.dev/api/models/providers/anthropic; independent: UNVERIFIED (no task-matched measurement read) |
| `gemini-3.5-flash-lite` | `cliproxyapi/gemini-3.5-flash-lite` | UNKNOWN (catalog map empty) | google-antigravity / UNKNOWN (opaque) | 1.0M | 65.5K | TTFT 6.59 s (AA default view) | Intelligence 12 | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: https://artificialanalysis.ai/models (default view) |
| `gemini-3.8-flash-tiered` | `cliproxyapi/gemini-3.8-flash-tiered` | UNKNOWN (catalog map empty) | google-antigravity / UNKNOWN (opaque) | 1.0M | 65.5K | UNKNOWN (no measurement) | Intelligence 41 vs 59 release analysis (disputed | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: https://artificialanalysis.ai/models (default view) |
| `gpt-5.6-luna` | `cliproxyapi/gpt-5.6-luna` | UNKNOWN (catalog map empty) | openai-codex / Plus (opaque) | 272K | 128K | UNKNOWN (no measurement) | Intelligence 37; coding 75 older index (AA index version differs) | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | UNKNOWN (official model page not resolved); https://pi.dev/api/models/providers/openai-codex; independent: https://artificialanalysis.ai/models (default view) |
| `gpt-6-astra` | `cliproxyapi/gpt-6-astra` | UNKNOWN (catalog map empty) | openai-codex / Plus (opaque) | 272K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | UNKNOWN (official model page not resolved); https://pi.dev/api/models/providers/openai-codex; independent: UNVERIFIED (no task-matched measurement read) |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | UNKNOWN (catalog map empty) | openai-codex / Plus (opaque) | 272K | 128K | TTFT 8.98 s high / 100.86 s max (AA default view, max) | TB4 44% | Pi-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | UNKNOWN (official model page not resolved); https://pi.dev/api/models/providers/openai-codex; independent: https://artificialanalysis.ai/models (default view) |
| `gemini-4-argon` | `google/gemini-4-argon` | low, medium, high | google-antigravity / UNKNOWN (opaque) | 1049K | 33K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: UNVERIFIED (no task-matched measurement read) |
| `gemini-4-carbon` | `google/gemini-4-carbon` | low, medium, high | google-antigravity / UNKNOWN (opaque) | 1049K | 33K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: UNVERIFIED (no task-matched measurement read) |
| `gemini-4-hydrogen` | `google/gemini-4-hydrogen` | low, medium, high, xhigh | google-antigravity / UNKNOWN (opaque) | 1049K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: UNVERIFIED (no task-matched measurement read) |
| `gemini-pro-latest` | `google/gemini-pro-latest` | low, medium, high | google-antigravity / UNKNOWN (opaque) | 1049K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: UNVERIFIED (no task-matched measurement read) |
| `gemini-robotics-er-2-preview` | `google/gemini-robotics-er-2-preview` | minimal, low, medium, high | google-antigravity / UNKNOWN (opaque) | 131K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://ai.google.dev/gemini-api/docs/models; https://pi.dev/api/models/providers/google; independent: UNVERIFIED (no task-matched measurement read) |
| `gpt-6.1-terra` | `openai-codex/gpt-6.1-terra` | off, minimal, low, medium, high, xhigh, max | openai-codex / Plus (opaque) | 500K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | UNKNOWN (official model page not resolved); https://pi.dev/api/models/providers/openai-codex; independent: UNVERIFIED (no task-matched measurement read) |
| `gpt-6.2-astra` | `openai-codex/gpt-6.2-astra` | minimal, low, medium, high, xhigh, max | openai-codex / Plus (opaque) | 272K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | UNKNOWN (official model page not resolved); https://pi.dev/api/models/providers/openai-codex; independent: UNVERIFIED (no task-matched measurement read) |
| `gpt-6.2-sol` | `openai-codex/gpt-6.2-sol` | minimal, low, medium, high, xhigh, max | openai-codex / Plus (opaque) | 500K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | UNKNOWN (official model page not resolved); https://pi.dev/api/models/providers/openai-codex; independent: UNVERIFIED (no task-matched measurement read) |
| `beam-free` | `opencode-go/beam-free` | low, medium, high, xhigh, max | opencode-go / Go | 1049K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `claude-haiku-5-5` | `opencode-go/claude-haiku-5-5` | xhigh, max | opencode-go / Go | 1000K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `deepseek-v4-pro` | `opencode-go/deepseek-v4-pro` | high, max | opencode-go / Go | 1000K | 384K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | low, high, max | opencode-go / Go | 1000K | 384K | decode 182.1 t/s high (AA/LLMBenchmark, effort high) | Coding 56.6; TB4 19.7% | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: https://artificialanalysis.ai/models (default view) |
| `gemini-4-argon` | `opencode-go/gemini-4-argon` | low, medium, high | opencode-go / Go | 1049K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `glm-5.2` | `opencode-go/glm-5.2` | high, max | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `glm-5.3` | `opencode-go/glm-5.3` | low, high, max | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `glm-5.3-flash` | `opencode-go/glm-5.3-flash` | low, high, max | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `gpt-5.6-luna` | `opencode-go/gpt-5.6-luna` | low, medium, high, xhigh, max | opencode-go / Go | 1050K | 128K | UNKNOWN (no measurement) | Intelligence 37; coding 75 older index (AA index version differs) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: https://artificialanalysis.ai/models (default view) |
| `gpt-6-luna` | `opencode-go/gpt-6-luna` | off, low, medium, high, xhigh, max | opencode-go / Go | 1050K | 128K | UNKNOWN (no measurement) | Intelligence 28; TB4 13%; coding 57.4 older index (AA default view, max) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: https://artificialanalysis.ai/models (default view) |
| `grok-4.7` | `opencode-go/grok-4.7` | low, medium, high, xhigh | opencode-go / Go | 500K | UNKNOWN (vendor max output undocumented; 500K is context) | TTFT 32.59 s; decode 78.5 t/s (AA default view) | Intelligence 35 | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: https://artificialanalysis.ai/models (default view) |
| `hy3` | `opencode-go/hy3` | off, low, high | opencode-go / Go | 256K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `hy4` | `opencode-go/hy4` | off, high | opencode-go / Go | 1049K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `hy4-flash` | `opencode-go/hy4-flash` | off, high | opencode-go / Go | 1049K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `hy4-preview` | `opencode-go/hy4-preview` | off, high | opencode-go / Go | 1024K | 64K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `iceman-contributor-free` | `opencode-go/iceman-contributor-free` | UNKNOWN (catalog map empty) | opencode-go / Go | 262K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `kimi-k2.7-code` | `opencode-go/kimi-k2.7-code` | UNKNOWN (catalog map empty) | opencode-go / Go | 262K | 262K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `kimi-k3` | `opencode-go/kimi-k3` | max | opencode-go / Go | 1049K | 1049K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `kimi-k3.1-pro` | `opencode-go/kimi-k3.1-pro` | low, high, max | opencode-go / Go | 1049K | 1049K | TTFT 3.27 s; decode 30.9 t/s (AA default view) | Intelligence 46 | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: https://artificialanalysis.ai/models (default view) |
| `longcat-2.0` | `opencode-go/longcat-2.0` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `longcat-2.5-free` | `opencode-go/longcat-2.5-free` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 262K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `mimo-v2.5` | `opencode-go/mimo-v2.5` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `mimo-v2.5-pro` | `opencode-go/mimo-v2.5-pro` | UNKNOWN (catalog map empty) | opencode-go / Go | 1049K | 128K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `mimo-v2.6-flash` | `opencode-go/mimo-v2.6-flash` | UNKNOWN (catalog map empty) | opencode-go / Go | 1049K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `mimo-v2.6-pro` | `opencode-go/mimo-v2.6-pro` | UNKNOWN (catalog map empty) | opencode-go / Go | 1049K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `minimax-m3` | `opencode-go/minimax-m3` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `minimax-m3.1-flash` | `opencode-go/minimax-m3.1-flash` | low, medium, high, xhigh, max | opencode-go / Go | 1000K | 512K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `muse-spark-1.2-contributor` | `opencode-go/muse-spark-1.2-contributor` | minimal, low, medium, high, xhigh | opencode-go / Go | 1049K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `muse-spark-1.3-contributor` | `opencode-go/muse-spark-1.3-contributor` | minimal, low, medium, high, xhigh | opencode-go / Go | 1049K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `qwen3.7-plus` | `opencode-go/qwen3.7-plus` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `qwen3.8-flash` | `opencode-go/qwen3.8-flash` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `qwen3.8-max` | `opencode-go/qwen3.8-max` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 131K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `qwen4-max` | `opencode-go/qwen4-max` | UNKNOWN (catalog map empty) | opencode-go / Go | 1000K | 262K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |
| `step-5-preview` | `opencode-go/step-5-preview` | low, medium, high | opencode-go / Go | 1000K | 66K | UNKNOWN (no measurement) | UNKNOWN (no measurement) | catalog-listed; local Pi-listed UNKNOWN; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | https://dev.opencode.ai/v2/docs/console/go; https://pi.dev/api/models/providers/opencode-go; independent: UNVERIFIED (no task-matched measurement read) |

**6b. Cost, allowance, cache, and privacy:**

| Model | Price in / out | Cached read / write | Peak / off-peak | Monthly allowance | 5h / week / month | Vendor estimate | Retention / training |
|---|---|---|---|---|---|---|---|
| `claude-fable-5-2` | $8/$40 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `claude-haiku-5-5` | $0.1/$0.5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `claude-opus-4-6-thinking` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `claude-sonnet-4-6` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-3.5-flash-lite` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-3.8-flash-tiered` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-5.6-luna` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-6-astra` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-6-sol` | UNKNOWN (gateway billing) | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-4-argon` | $2/$10 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-4-carbon` | $2/$10 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-4-hydrogen` | $1.5/$7.5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-pro-latest` | $2/$12 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gemini-robotics-er-2-preview` | $1/$5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-6.1-terra` | $1/$5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-6.2-astra` | $8/$40 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-6.2-sol` | $2/$10 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `beam-free` | $0/$0 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `claude-haiku-5-5` | $0.1/$0.5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | $15 | $3 / $7.50 / $15 (5h / week / month) | 19,230 (vendor estimate, not quota) | UNKNOWN (route-specific vendor privacy claim not read) |
| `deepseek-v4-pro` | $0.66/$1.98 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | $15 | $3 / $7.50 / $15 (5h / week / month) | 5,200 (vendor estimate, not quota) | 0 days; ZDR valid through 2026-11-30 |
| `deepseek-v4.1-flash` | $0.15/$0.6 Pi.dev catalog; API/plan boundary separate | $0.003 / UNKNOWN | $0.30/$1.20 peak; $0.15/$0.60 off-peak; UTC windows published | $100 | $20 / $50 / $100 (5h / week / month) | 216,670 (vendor estimate, not quota) | 0 days; ZDR valid through 2026-11-30 |
| `gemini-4-argon` | $2/$10 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | $30 | $6 / $15 / $30 (5h / week / month) | 2,120 (vendor estimate, not quota) | 0 days (vendor privacy table) |
| `glm-5.2` | $1.4/$4.4 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `glm-5.3` | $1.4/$4.4 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `glm-5.3-flash` | $0.15/$0.5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-5.6-luna` | $0.2/$1.2 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (opaque plan; no token quota published) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `gpt-6-luna` | $0.1/$0.5 Pi.dev catalog; API/plan boundary separate | $0.01 / $0.125 | UNKNOWN (no variant read) | $15 | $3 / $7.50 / $15 (5h / week / month) | 21,130 (vendor estimate, not quota) | UNKNOWN (route-specific vendor privacy claim not read) |
| `grok-4.7` | $2/$6 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `hy3` | $0.14/$0.58 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `hy4` | $0.834/$2.501 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `hy4-flash` | $0/$0 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `hy4-preview` | $0.834/$2.501 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `iceman-contributor-free` | $0/$0 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `kimi-k2.7-code` | $0.95/$4 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `kimi-k3` | $3/$15 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `kimi-k3.1-pro` | $2/$10 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | $15 | $3 / $7.50 / $15 (5h / week / month) | 735 (vendor estimate, not quota) | UNKNOWN (route-specific vendor privacy claim not read) |
| `longcat-2.0` | $0.3/$1.2 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `longcat-2.5-free` | $0/$0 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `mimo-v2.5` | $0.14/$0.28 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `mimo-v2.5-pro` | $0.435/$0.87 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `mimo-v2.6-flash` | $0.14/$0.28 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `mimo-v2.6-pro` | $0.435/$0.87 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `minimax-m3` | $0.3/$1.2 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `minimax-m3.1-flash` | $0.15/$0.6 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | $20 | $4 / $10 / $20 (5h / week / month) | 19,380 (vendor estimate, not quota) | UNKNOWN (route-specific vendor privacy claim not read) |
| `muse-spark-1.2-contributor` | $0.1/$0.2 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `muse-spark-1.3-contributor` | $0.1/$0.2 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `qwen3.7-plus` | $0.4/$1.6 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `qwen3.8-flash` | $0.15/$0.47 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | $30 | $6 / $15 / $30 (5h / week / month) | 27,000 (vendor estimate, not quota) | UNKNOWN (route-specific vendor privacy claim not read) |
| `qwen3.8-max` | $2/$6 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `qwen4-max` | $1.5/$4.5 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |
| `step-5-preview` | $1/$2.7 Pi.dev catalog; API/plan boundary separate | UNKNOWN (vendor page not read for this candidate) | UNKNOWN (no variant read) | UNKNOWN (not published / not read) | UNKNOWN (vendor allowance not read for this candidate) | UNKNOWN (no vendor estimate) | UNKNOWN (route-specific vendor privacy claim not read) |

**6c. Subscription-aware normalization:**

- `opencode-go/deepseek-v4.1-flash` is the only candidate with a vendor-published $100 monthly allowance and vendor request estimate in current local evidence; the estimate is not a token quota. Its `high` effort route is the cost/performance default for high-frequency coding/test work; `max` is not recommended.
- `opencode-go/deepseek-v4-pro` is a high-quality exception candidate with a smaller $15 allowance; use only for a contested/high-complexity task at `high`, not as a blanket default.
- `opencode-go/glm-5.3`, `glm-5.3-flash`, and other GLM rows are Pi catalog candidates with price metadata but no vendor allowance/independent task-matched measurement in this refresh; they remain `UNVERIFIED`, not recommendations.
- The user term `PSIC` is preserved as an unresolved label; no model route is inferred from it.
- Independent comparison pages were read in `default view` where stated; no common effort filter was available on those pages, so cross-model ranks are directional only.

## 7. Refresh ledger 2026-11-20

This scan was run after the HA/matrix authorization. The scan command was `node scripts/catalog.mjs --json`; the runtime check was `node scripts/preflight.mjs --json --refresh`. It returned 87 catalog rows and 61 Pi-listed runtime models: 27 `cliproxyapi` and 34 `opencode-go`. `google-antigravity`, `openai-codex`, and `openrouter` were configured but unavailable to the runtime probe.

### 7a. Genuine NEW rows

The local `seen.json` baseline had no OpenCode Go entries, so all 33 `opencode-go` rows are a baseline artifact rather than genuine releases. They are already covered by the 2026-11-19 ledger and were not reclassified as new. The 11 genuine new rows are:

| Route | Context / max out | Accepted effort | Pi catalog price in/out | Plan or quota evidence | State |
|---|---:|---|---:|---|---|
| `openai-codex/gpt-6.1-terra` | 500K / 128K | off, minimal, low, medium, high, xhigh, max | $1 / $5 | Plus 5h/week limits opaque | Pi catalog-listed; entitlement and inference UNKNOWN |
| `openai-codex/gpt-6.2-astra` | 272K / 128K | minimal, low, medium, high, xhigh, max | $8 / $40 | Plus 5h/week limits opaque | Pi catalog-listed; entitlement and inference UNKNOWN |
| `openai-codex/gpt-6.2-sol` | 500K / 128K | minimal, low, medium, high, xhigh, max | $2 / $10 | Plus 5h/week limits opaque | Pi catalog-listed; entitlement and inference UNKNOWN |
| `anthropic/claude-fable-5-2` | 1M / 128K | xhigh, max | $8 / $40 | Anthropic plan/quota opaque; native OAuth state requires re-login | Catalog-listed; local route unavailable |
| `anthropic/claude-haiku-5-5` | 1M / 128K | low, medium, high, xhigh, max | $0.10 / $0.50 | Anthropic plan/quota opaque; native OAuth state requires re-login | Catalog-listed; local route unavailable |
| `google/gemini-4-argon` | 1.0M / 32K | low, medium, high | $2 / $10 | Antigravity work-based limits opaque | Catalog-listed; local route unavailable |
| `google/gemini-4-carbon` | 1.0M / 32K | low, medium, high | $2 / $10 | Antigravity work-based limits opaque | Catalog-listed; local route unavailable |
| `google/gemini-4-hydrogen` | 1.0M / 66K | low, medium, high, xhigh | $1.50 / $7.50 | Antigravity work-based limits opaque | Catalog-listed; local route unavailable |
| `google/gemini-4-neon` | 1.0M / 66K | low, medium, high, xhigh | $3 / $15 | Antigravity work-based limits opaque | Catalog-listed; local route unavailable |
| `google/gemini-pro-latest` | 1.0M / 66K | low, medium, high | $2 / $12 | Antigravity work-based limits opaque | Catalog-listed; local route unavailable |
| `google/gemini-robotics-er-2-preview` | 128K / 66K | minimal, low, medium, high | $1 / $5 | Antigravity work-based limits opaque | Catalog-listed; local route unavailable |

Pi catalog prices above are list-price metadata, not proof of subscription billing or gateway markup. The 32K output models are not candidates for code-generating or review defaults under the repository's 32K floor rule.

### 7b. Official OpenCode Go pricing and current model evidence

The official endpoint `https://opencode.ai/inference/go/v1/models` was fetched on 2026-11-20. It reports prices per 1M tokens and plan-specific monthly usage accounting. The official Go documentation says Go is $10/month, Go Plus $40/month, and Go Teams $20/member/month with a two-member minimum; paid models share the plan allowance, with 5-hour = 20%, weekly = 50%, and monthly = 100%. These are spending/usage-accounting limits, not token quotas.

| Model | Context / max out | Effort | Price in/out; cache read | Go / Go Plus / Teams monthly usage | Privacy / retention |
|---|---:|---|---:|---:|---|
| `opencode-go/deepseek-v4.1-flash` | 1M / 384K | low, high, max | $0.15 / $0.60; $0.003 | $100 / $200 / $105 | ZDR; DeepSeek agreement valid through 2026-11-30 |
| `opencode-go/deepseek-v4-pro` | 1M / 384K | high, max | $0.66 / $1.98; $0.022 | $15 / $60 / $20 | ZDR; DeepSeek agreement valid through 2026-11-30 |
| `opencode-go/glm-5.3` | 1M / 131K | low, high, max | $1.40 / $4.40; $0.26 | $500 / $1000 / $505 | ZDR |
| `opencode-go/glm-5.3-flash` | 1M / 131K | low, high, max | $0.15 / $0.50; $0.03 | $60 / $180 / $65 | ZDR |
| `opencode-go/gpt-6-luna` | 1.05M / 128K | none, low, medium, high, xhigh, max | $0.10 / $0.50; $0.01 | $15 / $60 / $20 | 30-day abuse-monitoring logs |
| `opencode-go/claude-haiku-5-5` | 1M / 128K | low, medium, high, xhigh, max | $0.10 / $0.50; $0.01 | $15 / $60 / $20 | 30-day retention |
| `opencode-go/gemini-4-argon` | 1.05M / 66K | low, medium, high | $2 / $10; $0.10 | $30 / $120 / $35 | 55-day retention; 50% discount through 2026-11-30 |
| `opencode-go/minimax-m3.1-flash` | 1M / 512K | low, medium, high, xhigh, max | $0.15 / $0.60; $0.015 | $20 / $80 / $25 | ZDR |
| `opencode-go/qwen3.8-flash` | 1M / 131K | low, medium, xhigh | $0.15 / $0.47; $0.016 | $30 / $90 / $35 | ZDR |
| `opencode-go/kimi-k3.1-pro` | 1.05M / 1.05M | low, high, max | $2 / $10; $0.20 | $15 / $60 / $20 | ZDR |
| `opencode-go/longcat-2.5-free` | 1M / 262K | provider does not publish effort levels | $0 / $0 | no monthly allowance published | ZDR; free promotional route |

The OpenCode Go routes above are price- and plan-documented but still require local entitlement and bounded inference evidence. No route was promoted solely because its list price was lower.

### 7c. CLIProxyAPI and Pi price boundary

| Surface | Verified price evidence | What remains unknown |
|---|---|---|
| CLIProxyAPI public catalog | The official User API documents `/user/models` as a public cluster catalog without pricing; `/user/models/accessible` is authenticated and can return per-provider price ladders and observed availability. | The local CLIProxyAPI endpoint and authenticated user scope were not queried for prices in this refresh; gateway markup, billing tier, and accessible-model prices remain UNKNOWN. |
| Pi native catalog | Pi documents model pricing metadata in its catalog; `scripts/prices.mjs` matched native `opencode-go/deepseek-v4.1-flash` at `$0.15/$0.60` and `deepseek-v4-pro` at `$0.66/$1.98`. | `Pi.dev/cliproxyapi` is not a public pricing source in this runtime (`HTTP 404`); proxy routes must not inherit native prices as billing facts. |
| Public cross-checks | `models.dev` and LiteLLM provide list-price cross-checks for some model IDs. | They do not establish the user's CLIProxyAPI account price or subscription entitlement. |

### 7d. Community evidence

Bounded Reddit searches and original-page fetches were consulted for OpenCode Go/CLIProxyAPI user feedback. The usable signals were anecdotal: DeepSeek Flash is often described as fast, reasoning-heavy models as slower, and latency can differ between Pi, OpenCode Go, and first-party routes. One small uncontrolled comparison reported higher median latency through OpenCode Go than the official route; other reports described Pi being faster for the same model and occasional DeepSeek Pro timeouts. The Reddit fetches did not provide a stable, independently reproducible benchmark body, so none of these observations changes a default route or a price cell. Community sources are leads, not verified facts.

Sources accessed 2026-11-20:
- OpenCode Go docs: https://opencode.ai/docs/console/go/
- OpenCode Go model endpoint: https://opencode.ai/inference/go/v1/models
- Pi model docs: https://docs.pi.dev/latest/models and https://docs.pi.dev/latest/models-configuration
- CLIProxyAPI User API: https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md
- CLIProxyAPI management API: https://github.com/router-for-me/CLIProxyAPI/blob/main/docs/management-api-v8.md
- Pi CLIProxyAPI provider: https://github.com/router-for-me/pi-cliproxyapi-provider
- Community leads: https://www.reddit.com/r/opencode/comments/1xkyksb/deepseek_v41_flash_on_opencode_go_vs_the_official/, https://www.reddit.com/r/opencode/comments/1xdkj9a/considering_opencode_go/, https://www.reddit.com/r/opencode/comments/1tpt4ou/is_opencode_suppose_to_be_slow/

Open items: CLIProxyAPI authenticated pricing/availability, direct gateway entitlement, remaining quota, five-hour reset state, exact account-to-model routing, community reproducibility, and the incomplete `seen.json` baseline for OpenCode Go.

## 8. Authenticated gateway refresh 2026-11-21

The authenticated OpenCode Go catalog endpoint `https://opencode.ai/inference/go/v1/models` returned 31 models on 2026-11-21. The new `scripts/cliproxyapi-catalog.mjs` normalizes the same response shape for CLIProxyAPI and preserves every upstream family without treating the catalog as entitlement or inference proof.

### 8a. Provider families returned by the authenticated catalog

| Provider family | Models | Evidence | Automatic role assignment |
|---|---:|---|---|
| Alibaba/Qwen | 4 | official gateway metadata; Qwen3.8 Flash has independent benchmark/user evidence | `qwen3.8-flash` for product/visual design only |
| Anthropic/Claude | 1 | official gateway metadata only | none |
| DeepSeek | 2 | official metadata, current Artificial Analysis comparison, bounded user feedback | Flash for coding/architecture; Pro remains explicit fallback |
| Google/Gemini | 1 | official gateway metadata only | none |
| Meituan/LongCat | 2 | official gateway metadata only | none |
| Meta/Muse | 2 | official gateway metadata only | none |
| MiniMax | 2 | official gateway metadata only; M3.1 Flash is recent | none |
| Moonshot/Kimi | 3 | official gateway metadata only | none |
| OpenAI | 2 | official gateway metadata only | none; global default unchanged |
| Reflection/Beam | 1 | official gateway metadata only; free promotional state | none |
| StepFun | 1 | official gateway metadata only | none |
| Tencent/Hy | 4 | official gateway metadata only | none |
| Xiaomi/MiMo | 2 | official gateway metadata only | none |
| xAI/Grok | 1 | official gateway metadata only | none |
| ZhipuAI/GLM | 2 | official gateway metadata only | none |
| Unknown | 1 | provider family absent from response metadata | none |

Complete model IDs returned: `deepseek-v4.1-flash`, `deepseek-v4-pro`, `glm-5.3`, `grok-4.7`, `muse-spark-1.2-contributor`, `muse-spark-1.3-contributor`, `glm-5.3-flash`, `gpt-5.6-luna`, `gpt-6-luna`, `claude-haiku-5-5`, `hy3`, `hy4-preview`, `kimi-k2.7-code`, `kimi-k3`, `mimo-v2.6-flash`, `mimo-v2.6-pro`, `minimax-m3`, `minimax-m3.1-flash`, `longcat-2.0`, `step-5-preview`, `beam-free`, `qwen3.8-max`, `qwen3.8-flash`, `qwen3.7-plus`, `kimi-k3.1-pro`, `iceman-contributor-free`, `gemini-4-argon`, `hy4`, `longcat-2.5-free`, `hy4-flash`, `qwen4-max`.

### 8b. Evidence-weighted role decisions

- The active matrix now assigns `cliproxyapi/gpt-6.1-sol:high` to coding, test, research, debugging, architecture, data-engineering, and related roles. The earlier OpenCode Go/DeepSeek measurements remain historical evidence only and do not authorize the current route. These are independent/field signals, not entitlement proof.
- `opencode-go/deepseek-v4-pro:high` remains a manual alias and HA candidate, not the blanket default. Artificial Analysis v5 reports 23 at Max and 21 at High, with a higher Go allowance burn; user reports describe strong quality but fast quota exhaustion and occasional timeouts.
- `opencode-go/qwen3.8-flash:medium` is assigned to `product-designer` and `visual-designer`. It has 1M context, 131K output, multimodal input, tools, structured output, and current user/benchmark evidence for visual QA, Playwright, OCR, and multimodal work. A contradictory user report says it can be slower or weaker than DeepSeek Flash, so the assignment is role-specific rather than global.
- `cliproxyapi/gpt-5.6-luna:high` remains the global default for compatibility. The newer OpenCode Go GPT-6 Luna is cataloged and available as a selectable route, but changing the default would change the billing domain and lacks a fresh, task-matched inference comparison.
- Other authenticated models are fully cataloged and selectable but remain unassigned because only official metadata exists or the model lacks task-matched independent evidence. No benchmark score or user claim was invented.

Sources accessed 2026-11-21:
- Official OpenCode Go catalog: https://opencode.ai/inference/go/v1/models
- CLIProxyAPI User API: https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md
- Artificial Analysis DeepSeek comparison: https://artificialanalysis.ai/providers/deepseek
- Artificial Analysis Qwen model page: https://artificialanalysis.ai/models/qwen3-8-flash-next
- Independent OpenCode Go benchmark: https://benchmarks.resyst.cl/models/deepseek-v4.1-flash-opencode-go/
- OpenCode Go benchmark dossier: https://github.com/alikhan37544/AI-Tools-Benchmark-for-Opencode/blob/main/README.md
- User feedback: https://www.reddit.com/r/opencode/comments/1xkyksb/deepseek_v41_flash_on_opencode_go_vs_the_official/, https://www.reddit.com/r/opencodeCLI/comments/1wfemqv/deepseek_v4_pro_on_opencode_go_was_amazing_until/, https://www.reddit.com/r/opencode/comments/1w0iv99/qwen38flash_is_now_available_in_opencode_go/

All authenticated routes remain `catalog-listed`/`Pi-listed`; CLIProxyAPI `entitled`, `inference-verified`, and `quota-verified` states remain UNKNOWN unless separately proven.

## 9. Refresh ledger 2026-11-29

This refresh covers the four routes currently assigned by `scripts/matrix.mjs --json`: `opencode-go/deepseek-v4.1-flash:high`, `opencode-go/deepseek-v4-pro:high`, `cliproxyapi/go/deepseek-v4.1-flash:high`, and `cliproxyapi/gemini-4-hydrogen-xhigh`. No route, alias, `auth.json`, `ha.json`, or provider configuration was changed. The authoritative OpenCode model endpoint was fetched on 2026-11-29 and resolves the earlier `$80` documentation figure to `monthly_usage.go = 100` for both DeepSeek routes; therefore the canon keeps `$100/$50/$20` for Flash and `$15/$7.50/$3` for Pro.

### 9a. Canonical parameter matrix

Sources accessed 2026-11-29: `https://opencode.ai/inference/go/v1/models` (primary catalog), `https://api-docs.deepseek.com/quick_start/pricing/` and `https://api-docs.deepseek.com/news/news260910/` (primary vendor), `https://dev.opencode.ai/v2/docs/console/go` (primary plan documentation), `https://cloud.google.com/model-garden/pricing`, `https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/4-hydrogen`, `https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-hydrogen`, and `https://docs.cloud.google.com/gemini-enterprise-agent-platform/resources/zero-data-retention` (primary upstream). Local evidence came from `preflight --json --refresh`, `catalog.mjs --json`, `prices.mjs --json`, `benchmark.mjs --json`, and `matrix.mjs --json` on 2026-11-29. Historical speed/benchmark values remain dated as recorded and were not re-measured.

| Parameter | `opencode-go/deepseek-v4.1-flash:high` | `opencode-go/deepseek-v4-pro:high` | `cliproxyapi/go/deepseek-v4.1-flash:high` | `cliproxyapi/gemini-4-hydrogen-xhigh` |
|---|---|---|---|---|
| `pi-route` | exact, Pi-listed | exact, Pi-listed | exact, Pi-listed | exact, Pi-listed; effort embedded in model id |
| `effort-level` | `high` | `high` | `high` | `xhigh` embedded; no suffix appended |
| `accepted-effort-levels` | `low`, `high`, `max` | `high`, `max` | upstream `low`, `high`, `max`; exact route map UNVERIFIED | upstream `low`, `medium`, `high`, `xhigh`; `minimal`/thinking budget rejected; exact route map UNVERIFIED |
| `billing-domain` | `opencode-go` | `opencode-go` | `opencode-go` upstream; gateway billing UNVERIFIED | `google-antigravity` |
| `plan-tier` | Go `$10/month`; local detected tier UNKNOWN | Go `$10/month`; local detected tier UNKNOWN | upstream Go; gateway plan UNVERIFIED | opaque Antigravity plan |
| `subscription-price-usd-month` | Go `$10`, Go Plus `$40`, Go Teams `$20/member` | Go `$10`, Go Plus `$40`, Go Teams `$20/member` | upstream Go prices; gateway price UNVERIFIED | UNKNOWN (not published) |
| `five-hour-window` | `$20` (20% of `$100`) | `$3` (20% of `$15`) | upstream `$20`; gateway applicability UNVERIFIED | UNKNOWN (not published) |
| `weekly-window` | `$50` (50% of `$100`) | `$7.50` (50% of `$15`) | upstream `$50`; gateway applicability UNVERIFIED | UNKNOWN (not published) |
| `monthly-allowance-usd` | `$100` current API | `$15` current API | upstream `$100`; gateway applicability UNVERIFIED | UNKNOWN (not published) |
| `vendor-request-estimate` | `216,670` historical estimate, not quota | `5,200` historical estimate, not quota | upstream historical estimate only | UNKNOWN |
| `price-input-per-mtok` | `$0.15` off-peak, `$0.30` peak | `$0.66` off-peak, `$1.32` peak | local catalog `$0.15`; upstream peak `$0.30`; gateway billing UNVERIFIED | upstream `$1.50`; gateway billing UNVERIFIED |
| `price-output-per-mtok` | `$0.60` off-peak, `$1.20` peak | `$1.98` off-peak, `$3.96` peak | local catalog `$0.60`; upstream peak `$1.20`; gateway billing UNVERIFIED | upstream `$7.50`; gateway billing UNVERIFIED |
| `cache-read-price` | `$0.003` off-peak, `$0.006` peak | `$0.022` off-peak, `$0.044` peak | local/upstream `$0.003` off-peak; gateway billing UNVERIFIED | upstream `$0.075`; gateway billing UNVERIFIED |
| `cache-write-price` | UNKNOWN (not published) | UNKNOWN (not published) | UNKNOWN (not published) | UNKNOWN (not published) |
| `peak-offpeak-variant` | 2x weekdays 01:00-04:00 and 06:00-10:00 UTC | 2x weekdays 01:00-04:00 and 06:00-10:00 UTC | upstream same window; gateway applicability UNVERIFIED | none published |
| `context-window` | `1,000,000` | `1,000,000` | `1,000,000` local | `1,000,000` local; upstream `1,048,576` |
| `max-output-tokens` | `384,000` | `384,000` | `16,400` local; upstream `384,000` | `65,500` local; upstream `65,536` foreground, continuation up to `1,048,576` |
| `decode-tokens-per-second` | `182.1` high, 2026-11-19 | UNKNOWN (no measurement read) | `182.1` upstream historical, route-level UNVERIFIED | UNKNOWN (no measurement read) |
| `ttft-answer-seconds` | UNKNOWN (no measurement read) | UNKNOWN (no measurement read) | UNKNOWN (no measurement read) | UNKNOWN (no measurement read) |
| `coding-index` | `56.6`, 2026-11-19 | Terminal-Bench 4.0 `21` at high, 2026-11-21 | `56.6` upstream historical, route-level UNVERIFIED | UNKNOWN as coding index; primary CWE-bench v2 `68.1% Pass@1` has no established post-2026-11-21 date |
| `intelligence-index` | UNKNOWN (no measurement read) | `23` max, `21` high, 2026-11-21 | UNKNOWN (no route-level measurement) | UNKNOWN (no measurement read) |
| `evidence-state` | Pi-listed; primary catalog verified 2026-11-29; inference NOT RUN this cycle; quota UNKNOWN | Pi-listed; primary catalog verified 2026-11-29; inference NOT RUN this cycle; quota UNKNOWN | Pi-listed; local benchmark correctness FAIL for 32K output floor; gateway price/quota UNVERIFIED; inference NOT RUN | Pi-listed; upstream limits verified 2026-11-29; gateway price/quota/entitlement UNVERIFIED; inference NOT RUN |
| `provenance` | OpenCode API + DeepSeek pricing + local preflight/catalog/benchmark, 2026-11-29 | OpenCode API + DeepSeek pricing/news + local scripts, 2026-11-29 | local scripts + upstream sources; route-level gateway source missing | Google primary docs + local preflight/benchmark, 2026-11-29 |
| `retention-and-training` | Disputed: OpenCode API `training:false`, `zdr:true`; DeepSeek policy states users can opt out of training use; no universal API-level zero-retention claim established | Same dispute as Flash | Same upstream dispute; gateway handling UNVERIFIED | Upstream: no training/fine-tuning without permission; abuse-monitoring prompts retained; Search grounding up to 3 days, Deep Research up to 7 days; gateway handling UNVERIFIED |

### 9b. Material changes and decisions

- No active route was changed. `scripts/benchmark.mjs` reports correctness `FAIL` because `cliproxyapi/go/deepseek-v4.1-flash` exposes only `16,400` local max output tokens while several assigned roles require the 32K output floor. This is an evidence finding, not an authorized alias rewrite.
- `opencode-go/deepseek-v4-pro` is still assigned to architecture, debugging, release and SRE roles. DeepSeek's 2026-09-14 notice says V4 Pro requests are routed to V4.1 Flash, while the 2026-11-29 OpenCode API still lists distinct IDs and limits. Keep the discrepancy visible; do not infer a retirement.
- Peak pricing and cache-read prices for both DeepSeek routes are now explicit. The 5-hour/weekly/monthly spending ceilings remain ceilings, not token quotas.
- `cliproxyapi/gemini-4-hydrogen-xhigh` keeps its GA upstream limits and retention exceptions, but the gateway price, entitlement, quota, and exact thinking-level registration stay UNVERIFIED.

### 9c. Open items

- Authenticated CLIProxyAPI route-level price, enabled model map, entitlement, and quota for `cliproxyapi/go/deepseek-v4.1-flash` and `cliproxyapi/gemini-4-hydrogen-xhigh`: UNVERIFIED.
- Bounded inference for all four routes: NOT RUN. Catalog visibility is not entitlement or inference proof.
- Post-2026-11-21 task-matched independent benchmark for the four routes: UNVERIFIED.
- DeepSeek training/retention conflict and the V4 Pro routing notice versus distinct OpenCode entries: UNRESOLVED.
- 16.4K gateway output floor versus assigned role requirements: confirmed by the local benchmark; no route substitution is authorized.

## 10. Refresh ledger 2026-12-14

This refresh combines the bounded live capture in `/tmp/pi-model-fit-refresh-20261214` with dated public evidence. It does not change aliases, roles, credentials, provider configuration, or route assignments. Catalog visibility remains separate from entitlement, inference, and quota proof.

### 10a. Current official model and subscription evidence

| Evidence area | Current finding | State |
|---|---|---|
| OpenCode Go plans | Go `$10/month`, Go Plus `$40/month`, Go Teams `$20/member/month`; published windows are 20% per 5 hours, 50% weekly, and 100% monthly. | Official, refreshed 2026-12-14 |
| OpenCode Go DeepSeek V4.1 Flash | `$100` default model allowance in the local canonical model record; current public results also expose Go Plus `$200` for this model. Prices are `$0.15/$0.60` off-peak and double at peak; cached read `$0.003` off-peak. | Official, plan-qualified; not a token quota |
| OpenCode Go DeepSeek V4 Pro | `$15` model allowance in the local canonical model record; `$0.66/$1.98` off-peak and `$1.32/$3.96` peak. | Official, default allowance; plan entitlement UNKNOWN |
| GPT-5.6 Luna | OpenAI API prices `$0.20` input, `$1.20` output, `$0.02` cached read, with cache-write pricing documented separately; OpenCode Go lists a `$15` model allowance. | Official, provider boundary preserved |
| Claude Sonnet 4.6 | Anthropic standard API price `$3` input and `$15` output; 1M context beta. Subscription/CLIProxyAPI allowance is not inferred from API pricing. | Official, allowance UNKNOWN |
| Gemini 4 Hydrogen | Google model ID `gemini-4-hydrogen`; 1,048,576-token context and 65,536 foreground output limit, with continuation capacity bounded by context. Standard API price `$1.50/$7.50`, cache `$0.075`. | Official, gateway entitlement/quota UNKNOWN |
| Antigravity / opaque plans | Work-based windows remain opaque; no token quota is stated. | UNKNOWN, preserved |

### 10b. Independent measurements and caveats

| Model | Current independent evidence | Use in fit |
|---|---|---|
| GPT-5.6 Luna | Artificial Analysis article reports Coding Agent Index `75` at max and article-era Intelligence Index `51`; stored current-page Intelligence Index `37` is retained because index versions differ. | Supports the existing default/developer and tests role fit; not a new route authorization. |
| Claude Sonnet 4.6 | Artificial Analysis reports `57 tok/s`, `108.05s` TTFT, 1M context, and no current Intelligence Index; Terminal-Bench 2.1 `71.2%`, Terminal-Bench Hard `53.0%`, and SciCode `50.1%`. | Supports debugging, QA, release, SRE, and verification quality; does not remove the 16.4K local output-floor finding. |
| Gemini 4 Hydrogen Xhigh | Artificial Analysis reports Intelligence Index `54`, `194 tok/s`, `39.06s` TTFT, 1M context, and Terminal-Bench 4.1 `55.1%`; Google model card and API docs provide the capability/limit boundary. | Supports oracle, reviewer, and security roles; gateway entitlement, price, inference, and quota remain UNKNOWN. |
| DeepSeek V4.1 Flash 1017 | Baudwell review updated 2026-12-10 reports DeepSWE v1.1 `77.0`, Vals coding `36.86%`, Terminal-Bench 4.0 `42.3`, and strong value for short concrete repository work but weaker long-horizon agent tasks. | Supports market-research, marketing, researcher, and scout assignments as value-oriented evidence; not a Pi route inference test. |

Benchmark values are not cross-comparable when benchmark version, harness, tools, effort, or sampling differs. No local inference probe was run in this refresh.

### 10c. Role and route decisions

The live role map remains unchanged: `architect` uses `opencode-go/deepseek-v4-pro:high`; `market-researcher`, `marketing-strategist`, and `researcher` use `cliproxyapi/go/deepseek-v4.1-flash:high`; `scout` uses `opencode-go/deepseek-v4.1-flash:high`; `developer` and `tests-expert` use `cliproxyapi/gpt-5.6-luna:high`; `debugger`, `qa`, `release`, `sre`, and `verifier` use `cliproxyapi/claude-sonnet-4-6:off`; `oracle`, `reviewer`, and `security` use `cliproxyapi/gemini-4-hydrogen-xhigh`; `summarizer` uses `cliproxyapi/gemini-3.5-flash-lite:low`.

The live inventory still reports `NO` for `companion`, `data-engineer`, `product-designer`, `technical-writer`, and `visual-designer`. The local `16.4K` output floor remains a `FAIL` for the verifier route and for DeepSeek Flash roles whose local max output is `16.4K`; no substitution is authorized. The Go billing domain is a single-account chokepoint in the live allowance record.

### 10d. Sources and unresolved gates

Sources accessed or read on 2026-12-14:
- OpenCode Go plans and model catalog: `https://opencode.ai/docs/console/go`, `https://opencode.ai/console`, `https://opencode.ai/inference/go/v1/models`
- OpenAI GPT-5.6 article/model pricing: `https://openai.com/index/gpt-5-6/`, `https://developers.openai.com/api/docs/models/gpt-5.6-luna`
- Anthropic Sonnet 4.6 announcement: `https://www.anthropic.com/news/claude-sonnet-4-6`
- Google model/API docs: `https://aistudio.google.com/docs/models`, `https://docs.cloud.google.com/gemini/platform/models/gemini/4-hydrogen`, `https://deepmind.google/models/model-cards/gemini-4-hydrogen/`
- Artificial Analysis: `https://artificialanalysis.ai/articles/gpt-5-6-has-landed/`, `https://artificialanalysis.ai/models/claude-sonnet-4-6/`, `https://artificialanalysis.ai/models/gemini-4-hydrogen`
- Independent DeepSeek review: `https://baudwell.com/blog/deepseek-v4-1-flash-coding`

Unresolved gates: CLIProxyAPI route-level entitlement, gateway billing, inference, and quota for DeepSeek Flash, Claude Sonnet 4.6, and Gemini 4 Hydrogen; Anthropic and Antigravity subscription windows; post-capture route correctness. The Hugging Face source was gated and the OpenAI help page returned a challenge page; neither was used as evidence.