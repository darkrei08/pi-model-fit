# MI-05 — Capacity estimates (OFFICIAL_LIMIT / EMPIRICAL_ESTIMATE / SCENARIO_ESTIMATE)

Date/access: 2026-12-14. Map #272, ticket #277 (retry attempt 2; attempt 1
hit the ChatGPT usage limit, no artifact was produced then). Method:
read-only synthesis of MI-01 (`2026-12-14-mi01-decision-ledger.md`), MI-02,
MI-04 (`2026-12-14-mi04-quota-contracts.md`), MI-06, MI-07 artifacts in
`references/research/`, plus local `references/plan-allowances.json`,
`references/observed-usage/2026-12-07.json`, `.../2026-12-09.json`,
`references/sent-effort-observations.json`, `references/model-observations.json`.
No probe, no inference, no purchase, no commit, no route/threshold/setting
change. No `quotaVerdict` input was touched.

## 0. Rules enforced (per ticket)

- Exactly three categories: **OFFICIAL_LIMIT** (vendor-published ceiling),
  **EMPIRICAL_ESTIMATE** (sufficiently attributable local usage),
  **SCENARIO_ESTIMATE** (documented billing formula x retrieved rates x
  low/typical/high request shapes). Anything else is `NOT ESTIMABLE` /
  `UNKNOWN (reason)` — never a fourth category, never a manufactured ceiling.
- Dollar-metered mixed-model usage draws **ONE normalized shared allowance**.
  Per-model dollar figures are exclusive-model equivalents, **never summed**
  (MI-04 §0, §1; OpenCode publisher page). OpenCode Go per-model dollars
  below are therefore *equivalents on the shared pool*, each row read as
  "if 100% of the pool were spent on this model".
- Command Code credits are **not** API dollars unless MI-04 proves the rate
  (MI-04 §0, §2): on Go/GOAT/Pro a credit is a usage-value unit; conversion
  is per plan/model (formula in §4). 1 credit = $1 is used only where MI-04
  states it (full-allowance models on GOAT; Copilot's own $0.01 rule).
- Opaque plans (Codex / Claude Code / Antigravity token ceilings):
  **NOT ESTIMABLE** unless attributable local quota movement suffices.
  None does (§6), so no ceiling is manufactured.
- Estimates **never** become quota authorization (§7). This artifact writes
  no `remaining`, no freshness, no pool identity.

Request shapes used for every SCENARIO row (tokens/request, input / cached
read / output incl. reasoning-as-output per `2026-12-08-token-estimation.md`):
- **L (low):** 500 / 5,000 / 250 — small scout turn, cold-ish cache.
- **T (typical):** 3,000 / 60,000 / 1,500 — mid-session agentic turn.
- **H (high):** 10,000 / 180,000 / 4,000 — long session, high-effort reasoning.
- **V (vendor, DeepSeek only):** 410 / 71,300 / 310 — the vendor's own assumed
  shape (`plan-allowances.json` deepseek-v4.1-flash `estTokensPerRequest`),
  kept as a cross-check, not as a host shape.

## 1. OFFICIAL_LIMIT — vendor-published ceilings only

| Domain / plan | Published ceiling (unit) | Window semantics (MI-04) |
|---|---|---|
| OpenCode Go ($10), Go Plus ($40), Go Teams ($20/member) | One **shared** dollar allowance; per-model monthly $ = exclusive equivalent (2026-11-22 local table superseded in semantics, §8-C1). Current per-model table: Console page not retrieved in MI-04; MI-06 native-catalog rows: deepseek-v4.1-flash $100 Go / $200 Plus, deepseek-v4-pro $15/$60, glm-5.3 $200/$400, minimax-m4 $15/$60, hy4-flash $100/$200, muse-spark-1.2/1.3 $60/$120 (each row = 100%-of-pool equivalent, never additive) | 5h rolling = 20%, weekly fixed Mon 00:00 UTC = 50%, monthly billing-cycle = 100% |
| Command Code GOAT ($10) | 14 credits / 5h, 35 credits / 7d; "up to $100 usage value"/mo; per-model allowances: deepseek-v4.1-flash + glm-5.3-flash $100, ling-3.1-flash $100, glm-5.3 $70, minimax-m3 2x (MI-04 §2) | Rolling 5h + 7d from first request; monthly resets at billing cycle |
| Command Code Pro ($20) / Max 10x ($100) / Max 20x ($200) / Team Pro ($40) | Pro: 16 cr/5h, 40 cr/7d, up to $110 usage; Max 10x: $150 credits, $45/5h, $90/wk; Max 20x: $300, $90/5h, $180/wk (MI-04 §2) | Same rolling semantics |
| Z.ai GLM Coding Plan Lite / Pro / Max | Credits: Lite 2,000/5h + 10,000/wk; Pro 12,000 + 60,000; Max 28,000 + 140,000. Multipliers (in/cached/out): GLM-5.4 4.6/1.1/16; GLM-5.3 6.9/1.7/24; GLM-5.3-Flash 1.15/0.28/4; MCP call = 1.2 cr; off-peak 50% (MI-04 §7) | 5h rolling per-consumption; weekly fixed 7d from subscription |
| GitHub Copilot Pro $10 / Pro+ $39 / Max $100 | 1,500 / 7,000 / 20,000 AI credits per month (base+flex), 1 credit = $0.01 USD of model usage (MI-04 §8b) | Monthly fixed, resets 00:00 UTC on the 1st; **no rollover** |
| OpenAI Codex (Plus / Pro tiers) | **No token quota published.** Only vendor *estimated* local-message ranges per 5h (e.g. Plus GPT-6 Luna 350–3,000 messages/5h), explicitly "estimates, not quotas" (MI-04 §3). These ranges are recorded here as published estimates, **not** OFFICIAL_LIMITs and not converted to tokens | Plus: 5h + weekly; Pro: no 5h, weekly only |
| Anthropic Pro / Max / Ultra | **No token/request number published.** Max = 5x Pro usage (relative only); Ultra multiplier UNKNOWN (MI-04 §4) | 5h session + weekly all-models; Ultra weekly-only (verified); Fable separate weekly pool |
| Google Antigravity (Free/Plus/Pro/Ultra) | **No prompt/token/request number published** ("work-based") (MI-04 §5) | Weekly (Free/Plus); Pro/Ultra 5h refresh until weekly cap |
| Kimi / MiniMax M Plan | Kimi: per-tier monthly credit totals UNKNOWN (MI-04 §6). MiniMax: tier multipliers 1x/3x/7.5x/11.5x only, absolute limits UNKNOWN (MI-04 §8a) | Kimi new: rolling 5h only (legacy: + weekly). MiniMax: 5h+weekly (Scale weekly-only) |

Free $0 routes (beam-free/contributor, hy4-flash, iceman, longcat, subq on
OpenCode; Command Code free models with daily counts glyph 1000/d, crux 400/d,
flint 1000/d, beam 1000/d per MI-06): where a daily count is published it is
an OFFICIAL_LIMIT for that free model only; where `monthlyUsd=null`
(`plan-allowances.json:206-239`) the ceiling stays **UNVERIFIED, not
unlimited** — see §6.

## 2. EMPIRICAL_ESTIMATE — attributable local usage

Attribution available: model, harness, aggregate tokens, aggregate cost.
**Not available in the Beacon aggregates: effort.** `sent-effort-observations.json`
is a separate carrier (gateway log 2026-12-04..08, `request_id` absent;
per-request keeper from 2026-12-11, i.e. after the 2026-12-07 Beacon window),
so no join to Beacon events is possible. Sent-effort dominance (deepseek-v4.1-flash
high 2133+1100 vs low 8+5; subq high 96+43 vs low 9+7) is therefore reported
as context, **not** as the effort of the measured events. Every empirical row
below is provisional for exactly this reason, and none may drive routing
(rubric §7).

### 2a. deepseek-v4.1-flash (OpenCode Go, dollar-metered)

Source: `references/observed-usage/2026-12-07.json` — generated
2026-12-07T17:19:40Z, windowDays 7, host-local Beacon log, harness pi_cli.
n = 943 events in **2 sessions** (session-clustered; effective independent
n ≈ 2, not 943). Aggregates: input 2,627,753; cached-read 170,082,176;
output 433,192; costUsd 1.164325.
- Per event: input 2,786; cached 180,381; output 459.
- **Cache ratio = 170,082,176 / (2,627,753 + 170,082,176) = 98.48%.**
- Cost check (off-peak rates .15/.003/.6 per 1M): 0.394 + 0.510 + 0.260 =
  $1.164 — matches recorded costUsd to rounding; the aggregates are
  internally consistent with off-peak billing, no peak surcharge in window.
- **Effort: UNKNOWN** (unattributed; dominant sent = high in the separate
  carrier, unjoinable — see above).
- Cost per request = 1.164325 / 943 = **$0.001235**.
- Capacity on the shared pool, read as exclusive equivalent ($100 Go /
  $20 per 5h / $50 per week): **≈80,970 requests/month; ≈16,190 per 5h
  window; ≈40,490 per week** — *for this host's observed shape only*,
  and only if 100% of the pool were spent on this model.
- Uncertainty/CI: **not computable** — aggregates only, no per-event
  distribution, and only 2 sessions. Per `2026-12-08-token-estimation.md`
  ("with no measurements, no usable margin exists"; margin rule needs
  >=10 runs), this is an order-of-magnitude planning figure. Sensitivity
  band across shapes (§3) is 22.5k–416.7k requests per $100 (≈19x), which
  is the honest uncertainty statement; the empirical point sits inside it.
- Direct comparison: the vendor's own estimate at shape V is 216,670
  requests/month per $100. This host's observed shape costs 2.7x more per
  request than V (larger uncached input and output, larger cache). Vendor
  request counts must not be used as host capacity.

### 2b. Free routes — observed shape, no capacity derivable

- subq-savant-1.4-free (`2026-12-09.json`, 1-day window, 2026-12-09):
  n = 430 events, 19 sessions; per event input 11,207, cached 169,717,
  output 685; **cache ratio 93.81%**; cost $0. Effort UNKNOWN (same join
  problem). No published ceiling and $0 price ⇒ requests-per-allowance is
  a division by an unpublished/zero quantity: **NOT ESTIMABLE**.
- iceman-contributor-free (2026-12-07 window): n = 95 events, 1 session;
  per event input 2,827, cached 114,795, output 354; cache ratio 97.6%;
  cost $0. Same verdict: **NOT ESTIMABLE** (shape recorded, capacity not).

### 2c. Everything else — no attributable usage artifact

No per-model token aggregates exist locally for glm-5.3, gpt-6-luna,
deepseek-v4-pro, qwen3.8-flash, minimax-m3.1-flash, claude-haiku-5-5,
any Command Code / Z.ai / Copilot / Kimi / MiniMax route, or any opaque
route. `model-observations.json` (captured 2026-11-19) carries third-party
speed/benchmark rows, not token usage. `sent-effort-observations.json`
carries effort counts only, no tokens. Empirical capacity for all of
these: **UNKNOWN (no attributable local usage)** — not zero, not estimated.

## 3. SCENARIO_ESTIMATE — OpenCode Go shared pool (per-model exclusive equivalents)

Formula: cost/req $ = (in·p_in + cached·p_cached + out·p_out) / 1e6;
capacity = exclusive-equivalent $ / cost-per-req. Rates are the local
2026-11-22 catalog rows in `plan-allowances.json` (labelled stale-evidence
in MI-04 §1 for the *equivalents*; the DeepSeek off-peak rates are
independently corroborated by the §2a cost match and MI-02's DeepSeek PAYG
row). Windows: 5h = 20% and week = 50% of the monthly equivalent — divide
the monthly figures by 5 (5h) or 2 (week) for window capacities. DeepSeek
peak hours (Mon–Fri 01:00–04:00, 06:00–10:00 UTC) halve every figure.
Long-context surcharges (gpt-6-luna >272K, claude-haiku-5-5 >100K in the
local rate rows) are out of shape: L/T/H cached+input stay below those
thresholds; sessions past them cost more than shown.

| Model (Go exclusive equiv) | Rates in/cached/out per 1M $ | L req/mo | T req/mo | H req/mo | V req/mo |
|---|---:|---:|---:|---:|---:|
| deepseek-v4.1-flash ($100) | .15 / .003 / .6 | 416,667 | 65,359 | 22,523 | 216,670 (vendor shape; matches vendor's published 216,670 ✓) |
| deepseek-v4-pro ($15) | .66 / .022 / 1.98 | 16,043 | 2,392 | 812 | — |
| gpt-6-luna ($15, local-equiv, stale) | .10 / .01 / .5 | 66,667 | 9,091 | 3,125 | — |
| minimax-m3.1-flash ($20, local-equiv, stale) | .15 / .015 / .6 | 66,667 | 8,889 | 3,030 | — |
| qwen3.8-flash ($30, local-equiv, stale) | .15 / .016 / .47 | 110,092 | 14,184 | 4,792 | — |
| claude-haiku-5-5 ($15, local-equiv, stale) | .10 / .01 / .5 | 66,667 | 9,091 | 3,125 | — |
| glm-5.3 ($200 Go, MI-06), gemini-4-argon, grok-4.7, kimi-k3, hy4 family | rates UNKNOWN in retrieved set | NOT ESTIMABLE | NOT ESTIMABLE | NOT ESTIMABLE | — |

Reading rule (repeated because it is the whole point of MI-04 §0): these
rows are alternatives, not a sum. A mixed workload spends one pool; the
blended capacity is pool-$ / weighted-cost-per-request over the actual
model mix, which needs the mix (unknown locally per model, §2c).
Go Plus equivalents are 2x Go on the MI-06 rows ($200 flash, $60 pro) —
capacity doubles at the same shape; Teams is per-member.

## 4. SCENARIO_ESTIMATE — Command Code (credits, never bare dollars)

Conversion (MI-04 §2): credits per $1 of usage = 100 / model-allowance-$.
Full-allowance model ($100 allowance): 1 credit = $1 usage. $70 model:
1 credit = $0.70 usage. Usage-$ per request uses the same shape math as
§3 at underlying API rates (Provider API from GOAT up is metered at
underlying rates, no markup, MI-04 §2).

| Plan / model | L | T | H |
|---|---|---|---|
| GOAT, deepseek-v4.1-flash ($100 allowance ⇒ 1cr=$1; caps 14cr/5h, 35cr/7d) | 58,333 req/5h · 145,833/wk | 9,150/5h · 22,876/wk | 3,153/5h · 7,883/wk |
| GOAT, glm-5.3 ($70 allowance ⇒ 1cr=$0.70 usage) | formula only: req = cap-cr · 0.70 / usage-$; usage-$ UNKNOWN (no $/token rate retrieved) ⇒ NOT ESTIMABLE | NOT ESTIMABLE | NOT ESTIMABLE |
| GOAT, minimax-m3 (2x) | credits/req halved vs underlying-rate computation; no rate retrieved ⇒ NOT ESTIMABLE numerically | NOT ESTIMABLE | NOT ESTIMABLE |
| Go plan ($1) | Provider API is extra-credits only, included allowance pays $0 of Provider API (MI-04 §2) ⇒ **0 included capacity; NOT ESTIMABLE as included quota** (extra-credit spend is PAYG, and auto-spent first — zero-spend NOT provable) | 0 | 0 |

Caveat: GOAT "up to $100 usage value/mo" is a dollar-usage description,
not a retrieved monthly credit count; the binding retrieved caps are the
5h/7d credit windows above. Monthly req = 100cr / credits-per-req only
under the full-allowance reading — flagged, not asserted as a limit.

## 5. SCENARIO_ESTIMATE — Z.ai credits & Copilot credits

Z.ai formula (MI-04 §7): credits/req = (in·m_in + cached·m_cached +
out·m_out) / 10,000; off-peak (outside Mon–Fri 14:00–18:00 UTC+8) halves
credits, doubling every capacity below. Monthly capacity is **not**
derived (no monthly window published; 5h replenishes per-consumption).

| Model (multipliers) | Shape | cr/req | Lite 2,000/5h · 10,000/wk | Pro 12,000 · 60,000 | Max 28,000 · 140,000 |
|---|---|---:|---:|---:|---:|
| GLM-5.3-Flash (1.15/.28/4) | L | 0.2975 | 6,723 · 33,613 | 40,336 · 201,681 | 94,118 · 470,588 |
| GLM-5.3-Flash | T | 2.625 | 762 · 3,810 | 4,571 · 22,857 | 10,667 · 53,333 |
| GLM-5.3-Flash | H | 7.79 | 257 · 1,284 | 1,541 · 7,706 | 3,595 · 17,975 |
| GLM-5.4 (4.6/1.1/16) | T | 10.38 | 193 · 962 | 1,156 · 5,780 | 2,697 · 13,488 |
| GLM-5.3 (6.9/1.7/24) | T | 15.87 | 126 · 630 | 756 · 3,780 | 1,764 · 8,822 |

(Vendor "estimated weekly token allowances" by cache-hit rate are
published ranges, explicitly estimates not quotas — MI-04 §7; not used.)

Copilot: documented formula is credits = usage-$ / 0.01 against monthly
pools of 1,500 / 7,000 / 20,000 credits (MI-04 §8b), i.e. $15/$70/$200 of
model usage. Per-model Copilot $/token rates were **not retrieved**, so
request/token capacity is **NOT ESTIMABLE** (formula ready, rates missing);
borrowing OpenCode/DeepSeek rates for Copilot's catalog would be exactly
the cross-catalog substitution MI-04/MI-07 forbid. No monthly rollover:
unused credits are forfeited, so no smoothing assumption is made.

API (non-subscription) reference, for formula completeness only — DeepSeek
PAYG at MI-02 rates ($0.15/$0.60 flash, $0.66/$1.98 pro per 1M, cache rates
from the local rows): per $1 of PAYG spend, flash ≈ 4,167 req (L) /
654 (T) / 225 (H). This is api-billing arithmetic, not subscription
capacity, and authorizes nothing.

## 6. Opaque plans — NOT ESTIMABLE (no manufactured ceilings)

- **OpenAI Codex / ChatGPT Work (Plus, Pro $100/$200/$500):** no published
  token quota; consumption varies by model, context, reasoning, speed
  (MI-04 §3). Published 5h local-message *estimate ranges* exist (§1) but
  are not quotas and cannot be converted to tokens without a per-message
  token distribution, which no local artifact supplies. Local quota
  *movement* artifacts: none attributable (no usage-% time series in the
  repo artifacts read). ⇒ token/request capacity **NOT ESTIMABLE**.
- **Anthropic Claude Code (Pro/Max/Ultra):** relative 5x only, Fable
  carved pool, no numbers (MI-04 §4). No token artifacts. ⇒ **NOT ESTIMABLE**.
- **Google Antigravity (Free/Plus/Pro/Ultra):** work-based, no numbers
  (MI-04 §5); the local "daily cap" note is uncorroborated (MI-04 C4).
  ⇒ **NOT ESTIMABLE**.
- **Kimi Code (Plus+):** monthly credit totals UNKNOWN (MI-04 §6);
  RMB wallet for Extra Usage is paid fallback, not included capacity.
  ⇒ **NOT ESTIMABLE**.
- **MiniMax M Plan:** multipliers only, no absolute limits, no reset
  semantics (MI-04 §8a); PAYG cache rate also UNKNOWN, so even the API
  scenario cannot be completed. ⇒ **NOT ESTIMABLE**.
- **Free $0 OpenCode routes with `monthlyUsd=null`** (beam-free, hy4-flash,
  iceman, longcat-2.5-free; MI-06 successors beam-contributor,
  muse-ember-1.1-free $0 limited-time): no published ceiling ⇒ capacity
  **NOT ESTIMABLE**, ceiling UNVERIFIED (not unlimited).

## 7. Rubric / quotaVerdict boundary — proposed distinction (operator approval required)

Verified constraint, not a preference: `scripts/lib/quota-verdict.mjs`
(`quotaVerdict`, consumed at `selector.mjs:406` gate 7) passes a
subscription route only on (a) fresh `remaining > 0` acquired this
operation, and for opencode-go additionally (b) `identityVerified===true`
with an attributed `billingPoolId`; opaque entries pass only with
`entitlementVerified`/`admissionVerified`. Stale or absent evidence ⇒
`unknown`; exhaustion ⇒ `fail`. Separately, `references/rubric.md:34`
("Unverified claims are labelled UNVERIFIED and never drive a change")
and `plan-allowances.json` note ("token volume ... must be quoted as an
estimate") forbid estimates from driving selection. An estimate in this
artifact is therefore **inadmissible** as quota evidence under current
rules — it has no freshness, no remaining, no pool identity.

Proposed operator-approved distinction (NOT implemented, NOT RUN):
introduce a reporting-only evidence class, e.g. `capacityEstimate:
{category: OFFICIAL_LIMIT|EMPIRICAL_ESTIMATE|SCENARIO_ESTIMATE, ...}`,
which (1) may be displayed in fit/planning output with its category and
shape assumptions, (2) is **never** mapped onto `remaining`, freshness,
or pool identity, and (3) leaves `quotaVerdict` verdicts bit-for-bit
unchanged. Until an operator approves that distinction in MI-12's schema
pass, every number here stays a planning estimate under the rubric rule.
This artifact does not implement it.

## 8. Conflicts and caveats found

- C1 (from MI-04, material here): `plan-quota-matrix.md:11,16` ("other
  models keep their own allowance", "Never treat a domain as one pool.
  opencode-go meters per model") contradicts the publisher page retrieved
  in MI-04 (one shared allowance; per-model $ = exclusive equivalent).
  MI-04's reading governs this artifact; the local matrix is superseded
  and must be corrected at MI-12 before any data update reads it.
- C2: vendor shape V (410 in / 310 out) vs this host's observed shape
  (2,786 in / 459 out / 180k cached): vendor request estimates overstate
  host capacity ≈2.7x for deepseek-v4.1-flash (§2a). Any prior use of
  216,670/mo as host capacity is invalid.
- C3: empirical effort attribution fails (Beacon aggregates carry no
  effort; sent-effort carriers are unjoinable, and the per-request one
  postdates the Beacon window). §2a keeps the number but marks it
  provisional; a stricter reading would move it to UNKNOWN. Recorded,
  not silently resolved.
- C4: local 2026-11-22 per-model equivalents/rates vs MI-06 2026-12-14
  native catalog: flash $100/$200 (Go/Plus) and pro $15/$60 agree where
  both exist; gpt-6-luna/minimax-m3.1-flash/qwen3.8-flash/haiku equivalents
  exist only in the stale local table ⇒ their §3 rows carry the stale tag.
  gemini-4-argon §3 ineligible: local row itself flags an inconsistent
  vendor price (plan-quota-matrix §5) and Google deprecated the model
  eff. 2026-12-15 (MI-06 C1).
- C5: `2026-12-08-token-estimation.md` Declared-error rule (no usable
  margin with <10 runs; hard stop at 80%) vs §2a (2 sessions): the
  empirical figure has no defensible margin; the 80% hard-stop rule for
  launch decisions still applies upstream of any use of these numbers.
- C6: Copilot credit dollars reconcile only as base+flex (MI-04 C5);
  any legacy premium-request arithmetic in older local notes is superseded.
- Version caveat: gateway v8.1.8 runtime vs v8.0.21 source checkout
  (MI-07 §5) affects effort-clamp reading, not the money math here.

## 9. Known / unknown / what would settle it

Known: shared-pool semantics and window percentages (OpenCode), credit
caps + conversion rule (Command Code GOAT/Pro), Z.ai credit caps +
multipliers + formula, Copilot credit pools + $0.01 rule, DeepSeek
off-peak rate validation against observed cost, one provisional empirical
cost/request for deepseek-v4.1-flash.
Unknown: current OpenCode per-model equivalents beyond MI-06 rows and all
non-DeepSeek Go token rates (glm-5.3, grok-4.7, kimi-k3, hy4); Command
Code glm-5.3/minimax-m3 $ rates and full per-model table; Copilot
per-model rates; Kimi monthly credits; MiniMax absolute limits/resets/
cache price; every opaque ceiling; empirical effort and per-event
variance; EUR Italy checkout totals (MI-02/MI-04 C7).
Would settle: authenticated Console Go page / models API with prices
(rates + equivalents, dated); Command Code full models table; Copilot
per-model credit price table; Beacon/keeper export joining
request_id -> tokens + sent effort per event (makes §2 attributable and
gives a variance for CIs, >=10 sessions per token-estimation rule);
operator-authenticated quota reads for pool identity (the only input
quotaVerdict may ever consume — MI-11 boundary, NOT RUN here).

## 10. Sources

Publisher (retrieved 2026-12-14 in MI-04/MI-06/MI-07, cited via those
artifacts; corroborated 2026-12-14 by web search for OpenCode Go flash
$100/$200 + 43,300/5h estimate, Z.ai formula/multipliers, Copilot
1cr=$0.01):
- https://opencode.ai/docs/console/go ; https://opencode.ai/console
- https://commandcode.ai/docs/resources/usage-limits ;
  https://commandcode.ai/docs/resources/pricing-limits ;
  https://commandcode.ai/docs/provider
- https://docs.z.ai/devpack/overview
- https://docs.github.com/en/copilot/concepts/billing-and-usage/individuals/billing
- https://help.openai.com/en/articles/20001516-managing-usage-with-gpt-6-astra-in-work-and-codex
- https://support.claude.com/en/articles/11049741-what-is-the-max-plan ;
  https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans
- https://antigravity.google/docs/plans
- https://www.kimi.com/code/docs/en/kimi-code/membership ;
  https://www.kimi.com/en/help/membership/membership-extra-usage
- https://platform.minimax.io/docs/m-plan/intro ;
  https://api-docs.deepseek.com/quick_start/pricing (via MI-02)
Local evidence (not 2026-12-14 retrieval):
`references/research/2026-12-14-mi01-decision-ledger.md` (D1, D14),
`2026-12-14-mi04-quota-contracts.md` §0-§10, `2026-12-14-mi06-model-discovery.md`
(native catalog rows, deprecations), `2026-12-14-mi07-route-capability.md`
§1-§2 (wire 16384, sent-effort carriers), `references/plan-allowances.json`
(capturedAt 2026-11-22; windows :50-53; flash :61ff; free routes :206-239;
command-code :386-410), `references/plan-quota-matrix.md:11,16` (C1),
`references/observed-usage/2026-12-07.json`,
`references/observed-usage/2026-12-09.json`,
`references/sent-effort-observations.json` (provenance blocks),
`references/research/2026-12-08-token-estimation.md` (Declared error),
`references/rubric.md:21,34`, `scripts/lib/quota-verdict.mjs`
(`quotaVerdict`), `scripts/lib/selector.mjs:406` (gate 7),
`references/research/2026-12-14-mi02-italy-subscription-inventory.md`
(PAYG rates, plan prices).
