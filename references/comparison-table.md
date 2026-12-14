# Model comparison table

Companion table for [`provider-index.md`](provider-index.md) and [`parameter-index.md`](parameter-index.md). Per-route canonical values remain in [`comparison-canon.md`](comparison-canon.md); this file holds the subscription-tier and model-family view used to decide which routes deserve a deeper per-route comparison. Access date for online rows: 2026-12-14.

## Selected comparison parameters

The full 24-parameter registry is in `parameter-index.md`. These eight parameters decide most role choices:

| Priority | Parameter | Why it decides |
|---:|---|---|
| 1 | `pi-route` | No route, no usable model. |
| 2 | `billing-domain` / `plan-tier` | Identifies which subscription or API account pays and where concentration risk sits. |
| 3 | `monthly-allowance-usd` / quota windows | Hard bound for dollar-metered OpenCode Go; opaque elsewhere. |
| 4 | `context-window` / `max-output-tokens` | Determines compaction reserve and the 32K output floor. |
| 5 | `accepted-effort-levels` / `effort-level` | Reasoning cost and role behaviour. |
| 6 | `price-input-per-mtok` / `price-output-per-mtok` | Cost only inside the mapped billing boundary. |
| 7 | `coding-index` / `intelligence-index` | Task fit; keep benchmark version and effort with the score. |
| 8 | `evidence-state` / `provenance` | Separates catalog, entitlement, inference and quota claims. |

## Provider and tier comparison

| Provider | Tier | Price/mo | Model families | Billing boundary | Quota window | Evidence gate |
|---|---|---:|---|---|---|---|
| `opencode-go` | Go | $10 | DeepSeek V4.1 Flash/V4 Pro, GLM-5.3, GPT-6 Luna, MiMo V2.6, muse-ember-1.1-free, beam-contributor | ONE shared dollar-metered key; model USD is exclusive equivalent, never additive | 5h rolling 20% / weekly Monday-fixed 50% / month 100% | published allowance; remaining quota UNKNOWN |
| `opencode-go` | Plus | $40 | same families, higher per-model USD allowance | dollar-metered key | same windows | published allowance; remaining quota UNKNOWN |
| `opencode-go` | Free | $0 | beam-contributor, hy4-flash, iceman-contributor-free, longcat-2.5-free; beam-free historical/deprecated | same key, no published ceiling | UNKNOWN | UNVERIFIED, not unlimited |
| `openai-codex` | Plus | $20 | GPT-6 Luna/Sol/Astra, 6.1/6.2 Sol | opaque shared account | 5h + weekly, no token quota | quota UNVERIFIED |
| `openai-codex` | Pro | $100/$200/$500 | same families | opaque shared account | weekly only, no token quota | quota UNVERIFIED |
| `google-antigravity` | Free / AI Pro / Ultra | $0 / $19.99 / $99.99-$199.99 | Gemini 3.8 Flash, 4 Argon/Carbon/Hydrogen/Neon | gateway projectId | free weekly; paid 5h + weekly, work-based | quota UNVERIFIED |
| `anthropic` | Pro / Max 5x / Max 20x | $20 / $100 / $200 | Fable 5.2, Opus 5.5, Opus 4.6 Thinking, Sonnet 4.6 | opaque subscription | 5h + weekly, no token quota | quota UNVERIFIED |
| `zhipu-glm` | Coding Lite / Pro / Max | $12.60 / $56 / $117.60 promotional | GLM-5.3, 5.3-Flash, 5.3-FlashX | GLM plan or API key or Go dollar row | UNKNOWN | quota UNKNOWN |
| `deepseek` | API | prepaid | DeepSeek V4.1 Flash, V4 Pro | direct API | no monthly cap; peak/off-peak UTC windows | catalog-listed |

## Model family comparison

| Model / route family | Context | Max output | API price in/out per 1M | Effort levels | Plan availability | Evidence gate | Verdict |
|---|---:|---:|---|---|---|---|---|
| `cliproxyapi/gemini-4-hydrogen-xhigh` | 1.0M | 65.5K | $1.50 / $7.50 | embedded xhigh | Google paid plans via gateway | pi-listed, user-confirmed; entitlement/quota UNVERIFIED | APPLIED to reviewer/oracle/security/verifier |
| `cliproxyapi/gemini-3.8-flash-high` | 1.0M | 65.5K | $0.75 / $3.75 | embedded high | Google paid plans via gateway | pi-listed; entitlement/quota UNVERIFIED | dated fallback until 2026-11-30 |
| Gemini 4 Argon | 1M unified budget | UNKNOWN (unified) | $2/$10 intro, $4/$20 from 2026-12-01 | catalog map UNKNOWN | Google AI Pro | catalog-listed; output UNRESOLVED | no replacement |
| Gemini 4 Carbon / Neon | 1M | UNKNOWN | $2/$10 or $3/$15 | low/medium/high, xhigh on Neon | Ultra / Pro | catalog-listed | no replacement without measured probe |
| `gpt-6.2-sol` | 1.05M vendor, 500K route cap | 128K | $2 / $10 | minimal to max | Codex Plus/Pro | catalog-listed; route/vendor conflict | no promotion |
| Claude Fable 5.2 | 1M | 128K | $8 / $40 | low to max | Anthropic paid | catalog-listed; native OAuth expired | future candidate only |
| `opencode-go/deepseek-v4.1-flash:high` | 1M | 384K | $0.15/$0.60 off-peak, $0.30/$1.20 peak | low/high/max | OpenCode Go all tiers | published allowance; remaining quota UNKNOWN | KEEP developer/tests-expert/scout |
| `opencode-go/deepseek-v4-pro:high` | 1M | 384K | $0.66/$1.98 off-peak, $1.32/$3.96 peak | high/max | OpenCode Go all tiers | published allowance; remaining quota UNKNOWN | KEEP architect/debugger/release/sre |
| GLM-5.3 / 5.3-Flash | 1M | 128K | $1.40/$4.40 and $0.15/$0.50 | low/high/max | GLM plan, Go $500/$60 rows | catalog-listed; quota UNKNOWN | keep latest, no role assignment |
| Free Go routes | UNKNOWN | UNKNOWN | $0 | UNKNOWN | Go key, no published ceiling | catalog-listed only | preserve as fallbacks |

## Open items

- `Massimo` and `Deep SIC` remain unresolved user terms; no model id is inferred for them.
- Google Gemini paid quota and Anthropic/OpenAI quotas are opaque: `UNKNOWN`, never token numbers.
- Gemini 4 output limits conflict between unified model-card budgets and route caps; keep both values until a vendor page settles it.
- Zhipu GLM Coding Plan windows are not published in indexed evidence.
- No new inference probe was authorized in this task; every recommendation above is document-based and marked accordingly.

## 2026-12-14 candidate and lifecycle overlay

| Candidate / lifecycle item | Stage | Current statement | Source | Next gate |
|---|---|---|---|---|
| `gpt-6.3-astra` | 4: catalog evidence | Candidate in OpenAI API catalog; not a Codex route claim | `mi06-openai-models-2026-12-14` | Pi listing, entitlement, inference, quota |
| `gpt-6.3-aira` | UNKNOWN | Candidate name retained, no retrieved model evidence | `mi06-openai-models-2026-12-14` | retrieve official model evidence |
| `muse-ember-1.1-free` | 4: catalog evidence | Current Go candidate; not proven Italy-available or entitled | `mi06-opencode-go-catalog-2026-12-14` | Pi listing and bounded inference |
| `mimo-v2.5` / `mimo-v2.5-pro` | lifecycle: deprecated | Replace with `mimo-v2.6-flash` / `mimo-v2.6-pro`; preserve old rows | `mi06-mimo-deprecations-2026-12-14` | none for current routing |
| `glm-5.2` | lifecycle: deprecated/provider-scoped | Replace with `glm-5.3`; historical OpenCode-Go-only row | `mi06-opencode-go-catalog-2026-12-14` | none for current routing |
| `beam-free` | lifecycle: deprecated | Replace with `beam-contributor`; retain promotional snapshot | `mi06-opencode-go-catalog-2026-12-14` | entitlement, inference and quota |
| `gemini-4-argon` | lifecycle: deprecated 2026-12-15 | Retain historical pricing and Pi-listing conflict note | `mi06-google-models-2026-12-14` | resolve catalog conflict if needed |

All benchmark values remain methodology-specific and dated. UNKNOWN is preferred to an unverified score; no benchmark row is averaged across AA, Terminal-Bench, LiveBench, SWE-bench, Epoch, Arena or Vals.
