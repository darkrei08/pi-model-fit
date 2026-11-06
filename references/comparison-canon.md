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
| `gemini-3.8-flash-high` | `cliproxyapi/gemini-3.8-flash-high` | low, medium, high | google-antigravity / UNKNOWN (per-account) | 1M | 65.5K | 120 | UNKNOWN | UNKNOWN | 41 or 59 (disputed) |
| `gemini-3.5-flash-lite` | `cliproxyapi/gemini-3.5-flash-lite` | UNKNOWN (not read from the catalog) | google-antigravity / UNKNOWN | 1M | 65.5K | UNKNOWN | 6.6 | UNKNOWN | 12 |
| `kimi-k3.1-pro` | `opencode-go/kimi-k3.1-pro` | UNKNOWN (not read from the catalog) | opencode-go / Go | 1M | 131K | 31 | 3.3 | UNKNOWN | 46 |
| `grok-4.7` | `opencode-go/grok-4.7` | UNKNOWN (not read from the catalog) | opencode-go / Go | 500K | 500K | 78 | 32.6 | UNKNOWN | 35 |

**2b. Cost and allowance**

| Model | Price in/out per 1M | Cached read / write | Peak variant | Monthly allowance | Windows | Vendor request estimate |
|---|---|---|---|---|---|---|
| `deepseek-v4.1-flash` | $0.15/$0.60 | $0.003 / UNKNOWN | $0.30/$1.20, 01-04 and 06-10 UTC weekdays | $100 | 5h $20 / wk $50 / mo $100 | 216,670 |
| `gpt-6-luna` | $0.10/$0.50 up to 272K | $0.01 / $0.125 | $0.20/$0.75 above 272K | $15 | 5h $3 / wk $7.50 | 21,130 |
| `gpt-6-sol` | API list $2.00/$10.00 (cache hit $0.20); Codex plan cost opaque | UNKNOWN | none published | UNKNOWN | 5h + week | UNKNOWN |
| `gpt-6.1-sol` | UNKNOWN (Codex plan, opaque) | UNKNOWN | none published | UNKNOWN | 5h + week | UNKNOWN |
| `gpt-5.6-luna` | $0.20/$1.20 up to 272K | $0.02 / $0.25 | $0.40/$1.80 above 272K | $15 | 5h $3 / wk $7.50 | 10,250 |
| `gemini-3.8-flash-high` | UNKNOWN (gateway catalog $0.75/$3.75; plan cost opaque) | $0.075 / UNKNOWN | none published | UNKNOWN | 5h + week (Pro/Ultra) | UNKNOWN |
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
| `gemini-3.8-flash-high` | 0 days (Antigravity terms) | Pi-listed, inference-verified locally, quota UNVERIFIED | disputed |
| `gemini-3.5-flash-lite` | UNKNOWN (plan page not read per model) | Pi-listed, inference-verified locally, quota UNVERIFIED | measured latency |
| `kimi-k3.1-pro` | 0 days | Pi-listed, no local dispatch recorded, quota UNVERIFIED | measured |
| `grok-4.7` | 30 days | Pi-listed, no local dispatch recorded, quota UNVERIFIED | measured |

Rows that matter for the decision: DeepSeek is the only route with a published, computable ceiling and a coding score within 1 point of the best; Gemini is the only 1M-context route that costs nothing per token but its intelligence score is unresolved; Codex routes reason best, and every one of them competes for the same single account's 5-hour window.

## 3. Decision record per role and alias

One line per assignment: what runs, why, what the evidence actually proves, and what would overturn it. `alias` rows resolve through `settings.json` exactly like role rows, so both are listed. **Evidence state** keeps the four gates separate and never promotes one to another: a local dispatch that succeeded proves `inference-verified` only, while entitlement and quota remain `UNVERIFIED` until the vendor states them.

| Target | Route:effort | Evidence state | Why | Overturned by |
|---|---|---|---|---|
| `developer` | `opencode-go/deepseek-v4.1-flash:high` | Pi-listed, inference-verified locally, quota **priced not verified** (published $100/mo, current consumption UNKNOWN) | parity coding at 1.5x decode, published allowance, keeps Codex free for review | a diff that fails review twice on DeepSeek |
| `tests-expert` | `opencode-go/deepseek-v4.1-flash:high` | same as `developer` | same, plus 384K output for large test files | same |
| `reviewer` | `cliproxyapi/gpt-6-luna:high` | Pi-listed, inference-verified locally (gate fallback on 2026-10-31), entitlement and quota UNVERIFIED | the only top-reasoning route available while Claude is dead | Claude re-login or Codex saturation |
| `security` | `cliproxyapi/gpt-6-luna:high` | same as `reviewer` | same, single-account chokepoint accepted for a low-frequency role | a second Codex account |
| `verifier` | `cliproxyapi/gemini-3.8-flash-high:medium` | Pi-listed, inference-verified locally, quota UNVERIFIED (work-based cap) | independence from the DeepSeek writer, 1M context for diffs | the disputed intelligence score resolving low |
| `architect`, `oracle` | `cliproxyapi/gemini-3.8-flash-high:medium` | Pi-listed, inference-verified locally, quota UNVERIFIED | rare decisions, 1M context, no per-token cost | a contested design needing Luna |
| `scout`, `researcher`, `market-researcher`, `marketing-strategist` | `cliproxyapi/gemini-3.8-flash-high:medium` | Pi-listed, inference-verified locally, quota UNVERIFIED | volume on the 8-account pool | an Antigravity account cap |
| `summarizer` | `cliproxyapi/gemini-3.5-flash-lite:low` | Pi-listed, inference-verified locally, quota UNVERIFIED | 6.6 s to answer, no tools needed | output quality complaints |
| `debugger`, `qa`, `release`, `sre` | `opencode-go/deepseek-v4.1-flash:high` | same as `developer` | volume plus reasoning, dollar-metered | allowance exhaustion |
| alias `native-luna`, `cliproxy-luna` | `gpt-5.6-luna:high` | Pi-listed, inference-verified locally, entitlement UNVERIFIED | current dotenv policy keeps 5.6 as the Luna default | a policy change to 6-luna |

## 4. How the table stays true

The snapshot is a reading, not a source. Refresh it only through the research stack defined in [`research-toolchain.md`](research-toolchain.md), and only with the interactive comparison pages read in their real state: set the vendor's own filters, pick the same effort level on both sides, expand the same columns, then record the filter state next to the numbers. A comparison captured from a default page view is not comparable with one captured from a filtered view, and both must say which they were.

Every refresh ends with: the dated table in this file (or a `reports/<date>-comparison.md` when the day's read matters more than the canon), `model-observations.json` updated, and `matrix --table` regenerated. A parameter that could not be read stays `UNKNOWN` and is listed in the report's open items.

## 5. Research log

Each entry records how a number was obtained, because the same page read two ways is not the same evidence.

| Date | Source | Layer used | State captured | What changed |
|---|---|---|---|---|
| 2026-10-31 | Artificial Analysis, Sol vs Luna comparison | BrowserOS Neo (Firecrawl scrape failed on this page: internal error; `firecrawl_interact` unavailable without database auth) | Max effort on both sides, default page view, no filters changed | GPT-6 Luna: Intelligence Index **28**, Terminal-Bench 4.0 **13%**, TTFT-answer at Max **97.7 s**. GPT-6 Sol: Terminal-Bench 4.0 **44%**, HLE-Diamond 45%, list $2.00/$10.00. Luna's standalone coding score of 57.4 comes from an older index and is not comparable with 28. |

The consequence is not cosmetic: on the only agentic benchmark both models share, Sol is more than three times Luna. Luna stays the cheap route; Sol is the route for review and terminal work when the Codex window allows it.
