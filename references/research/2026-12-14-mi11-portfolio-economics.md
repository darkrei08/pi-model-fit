# MI-11 — Subscription portfolio economics (Italy)

Date/access: 2026-12-14. Map #272. Ticket #283 (MI-11, grilling-grade).
Method: read-only synthesis of MI-01..MI-09 artifacts in
`references/research/2026-12-14-mi0{1..9}-*.md` plus local repo evidence
(`references/threshold-policy.json` capturedAt 2026-11-29,
`references/plan-allowances.json` capturedAt 2026-11-22, cited by MI-03).
No purchase, checkout, paid inference/probe, account read, credential-content
read, route/setting/threshold/billing change, or commit. **This artifact
recommends no purchase and no pricier plan for credits alone.** Every
scenario is a conditional comparison for an operator decision, not an
instruction to buy. USD list prices are never converted to EUR (MI-03 rule);
a converted figure appears only where the vendor published it.

## 0. Architectural invariants carried, not re-litigated (ranked by impact)

1. **Estimates never authorize quota.** `quotaVerdict` (`scripts/lib/quota-verdict.mjs`,
   consumed `selector.mjs:406` gate 7, via MI-05 §7) passes only on fresh
   `remaining > 0` with pool identity; every capacity number in MI-05 is a
   planning estimate with no freshness/remaining/pool identity and is
   inadmissible as quota evidence. Economics (this artifact) and admission
   (quota gate) are separate components; collapsing them is the central
   structural risk MI-12's proposed reporting-only `capacityEstimate` class
   must not introduce.
2. **Wire cap is an eligibility boundary independent of plan value.**
   cliproxyapi wire `maxTokens` 16384 (MI-01 G1, MI-07 §1) < 32768 output
   floor of floorRoles (developer, tests-expert, reviewer, oracle, security,
   verifier) and of every other 32768 role. Buying more quota on a
   cliproxyapi route does not fix this; generation budgets are NOT
   ENFORCEABLE on any route (MI-01 D6, all 7 roles in scope). Plan economics
   cannot compensate for a wire-layer defect — fix layer first (MI-12/MI-10).
3. **Thresholds are ADVISORY** (`threshold-policy.json:reporting`,
   MI-01 D1): below-threshold → ADVISORY, never FAIL; entitlement/inference/
   quota gates stay separate. Role coverage below is therefore advisory
   fit, never an entitlement claim.
4. **OpenCode Go is one shared pool** (MI-04 §0/§1, corrective C1 against
   local `plan-quota-matrix.md:11,16`): per-model monthly dollars are
   exclusive-model equivalents ("$1.50 on a $15-limit model uses 10% of your
   monthly allowance. So does $6 on a $60 limit") and are **never summed**.
   Any portfolio math that sums Go per-model equivalents overstates capacity
   by construction.
5. **Scout is pinned low effort, no reasoning, 16000 output** (MI-01 D2).
   Any scout:high proposal contradicts an operator decision and must be
   audited, not applied (MI-10's remit).
6. **gemini-4-argon is deprecated effective 2026-12-15**, auto-routing to
   gemini-4-carbon, while Pi still lists it current (MI-06 C1, MI-07 §3c).
   No portfolio scenario may rest on argon as a durable route.
7. **Zero-extra-spend is a per-domain billing property to prove, not assume**
   (MI-01 D14, MI-04 §10). Contract-level YES-conditional ≠ account-level
   proof; every account-state cell in MI-04 is NOT RUN.

## 1. Operator actual portfolio (proven) — holdings/prices UNKNOWN where unproven

Never invent holdings (MI-03 §5). Local evidence only (captured 2026-11-22
to 2026-12-09; NOT re-detected 2026-12-14, no plan detector run):

| Domain | Local evidence | Held tier | Actual paid price |
|---|---|---|---|
| opencode-go | `plan-allowances.json` `localAccountCount 1` (:57); list prices Go $10 / Go Plus $40 / Teams $20/member (:41,44,47) | **UNKNOWN** (Go vs Plus vs Teams not proven) | **UNKNOWN** (no invoice locally) |
| openai-codex | `localAccountCount 1` (:307); planDetectedBy JWT `chatgpt_plan_type` (:287); country catalog 2026-12-09: `{"openai":"plus"}` (MI-03 §5) | Plus **as recorded 2026-12-09, stale**; not re-detected | **UNKNOWN** (no EUR amount, no invoice) |
| anthropic | `localState` "native OAuth reported expired (invalid_grant) on 2026-10-31" (:352); Max list $100/$200 (:334,342) | **UNKNOWN**; native OAuth expired locally | **UNKNOWN** |
| google-antigravity | `localAccountCount 8` (:379); per-account tier not readable locally | **UNKNOWN** per account (Plus/Pro/Ultra a-undetermined) | **UNKNOWN** |
| command-code | `localAccountCount 0` (:407) | None held (local evidence) | — |
| Other domains (Kimi, Z.ai, MiniMax, Copilot, Cursor/X) | No local account evidence read in MI-03 §5 | **UNKNOWN / no evidence** | **UNKNOWN** |

- Credential files `/root/.pi/agent/auth.json`, `ha.json` EXIST (directory
  listing, MI-03 §5); contents NOT READ, key names NOT RUN. Existence proves
  nothing about paid price or entitlement.
- **Actual recurring total: UNKNOWN** (reason: sum of UNKNOWN paid prices;
  no hypothetical USD→EUR conversion permitted). This single unknown blocks
  any honest "maximum capacity within current spend" optimization (§5-D).
- Settlement evidence (operator-only): per-plan invoice/receipt export
  showing charged total, currency, tax line, period, renewal price/date;
  plus a dated plan-detector run. Until then, all scenario costs below are
  vendor list/headline, explicitly **not** the operator's actuals.

## 2. Italy alternatives compared

Currency discipline (MI-02/MI-03): EUR figures exist only for Google
(headline; VAT incl/excl UNKNOWN) and OpenCode's USD-symbol incl-22%-VAT
consumer headline ($12.20/$48.80 — **not EUR**, C-MI03-1). Everything else
is USD list with Italy EUR checkout incl. VAT **UNKNOWN** (authenticated/
client-rendered checkout, NOT RUN). Promo-vs-renewal: UNKNOWN except where
noted (Kimi promo-vs-list conflict, MI-02 local evidence).

| Plan | Effective monthly (labelled basis) | Included usage — OFFICIAL_LIMIT only | Estimated capacity (MI-05, labelled) | Zero-extra-spend (MI-04 §10) |
|---|---|---|---|---|
| Google AI Plus | 4.99 EUR/mo headline; VAT/annual UNKNOWN | Antigravity: weekly only (Free/Plus); opaque work-based, no numbers | NOT ESTIMABLE (opaque, MI-05 §6) | YES-conditional (Overages=Never); account NOT RUN |
| Google AI Pro | 21.99 EUR/mo headline; VAT/annual UNKNOWN | Antigravity Pro: 5h refresh until weekly cap + higher weekly; opaque | NOT ESTIMABLE | YES-conditional |
| Google AI Ultra | from 99.99 EUR/mo (tier floor, C-MI03-6); VAT/annual UNKNOWN | Highest 5h + weekly; opaque; no 5h limit is an Anthropic-idea — Google states highest quotas, not "no limit" | NOT ESTIMABLE | YES-conditional |
| OpenCode Go | $10/mo base; $12.20/mo consumer incl 22% VAT (USD symbol as rendered); 12-mo $108 pre-tax = $9/mo vendor-stated, incl-VAT term total UNKNOWN | **One shared $ allowance**; 5h rolling 20%, weekly fixed Mon 00:00 UTC 50%, monthly billing-cycle 100%. Per-model $ = exclusive equivalent (deepseek-v4.1-flash $100, deepseek-v4-pro $15, glm-5.3 $200 per MI-06 native catalog; other rows local-stale) | SCENARIO (MI-05 §3): flash $100-equiv ≈416,667 L / 65,359 T / 22,523 H req/mo; EMPIRICAL (host shape, 2 sessions, provisional): ≈80,970/mo @ $0.001235/req. Alternatives, never summed | YES-conditional (Use balance OFF; $0 Budget → 429). **Go Teams defaults Use-balance ON** |
| OpenCode Go Plus | $40/mo base; $48.80 incl VAT; 12-mo $432 pre-tax = $36/mo vendor-stated | Same shared pool; equivalents 2× Go on MI-06 rows (flash $200, pro $60) | SCENARIO ×2 at same shape vs Go (MI-05 §3) | YES-conditional (same switches) |
| OpenCode Go Teams | $20/member/mo list; incl-VAT UNKNOWN; monthly only | Per-member own allowance, "$5/month higher than Go on every model" equivalent | Per-member pool; not pooled across members | **Risk:** starts Use-balance ON — conditional YES only after verified OFF (NOT RUN) |
| Command Code Go | $1/mo + unnamed processing fee (total UNKNOWN) | Up to $10 usage (3 cr/5h, 6/7d); **Provider API from Go = extra-credits only, included allowance pays $0 of Provider API** | 0 included Provider-API capacity (MI-05 §4) | **NO** (extra credits auto-spent first; auto-reload exists) |
| Command Code GOAT | $10/mo + processing fee (total UNKNOWN) | 14 cr/5h, 35 cr/7d rolling; up to $100 usage value; credits are usage-value units, **not** $1 each (MI-04 §2/§5) | SCENARIO flash @full-allowance: 58,333 L / 9,150 T / 3,153 H req/5h (MI-05 §4); glm-5.3/minimax-m3 NOT ESTIMABLE (no $/token rate retrieved) | **NO** |
| Command Code Pro / Max 10x / Max 20x / Team | $20 / $100 / $200 / $40 (+fee where shown); totals UNKNOWN | Pro 16 cr/5h, 40/7d, up to $110 usage; Max 10x $150 cr ($45/5h,$90/wk); Max 20x $300 cr ($90/5h,$180/wk); Team Pro $40 cr | Formula-ready per model-rate gaps; monthly credit count for GOAT-class "up to $100 usage" flagged, not asserted (MI-05 §4) | **NO** |
| Command Code MOAT | $10/mo or $60/yr (+fee); $5/mo is **derived arithmetic on a published total, not vendor-stated** (MI-03 §2) | Per usage-limits doc (MI-02 local); contract ceilings not separately retrieved in MI-04 §2 → treat as UNKNOWN beyond MI-04 plan table | NOT ESTIMABLE on retrieved set | **NO** (same extra-credit mechanics, MI-04 §2) |
| OpenAI ChatGPT Plus | $20/mo USD; no annual; Italy EUR UNKNOWN (it-IT page renders no amounts, C-MI03-2) | **No token quota published**; vendor 5h local-message *estimate ranges* (Plus Luna 350–3,000/5h) are estimates, not limits. 5h+weekly; Codex+Work share one allowance | NOT ESTIMABLE (MI-05 §6) | UNKNOWN (automatic credit use documented; no hard-stop retrieved) |
| OpenAI Pro $100/$200/$500 | USD/mo, monthly only; EUR UNKNOWN | No 5h limit; weekly still applies; tier = higher API-credit allowances (MI-02) — **credits ≠ included quota** | NOT ESTIMABLE | UNKNOWN |
| Anthropic Pro | $20/mo; $17/mo annual-equiv ($200 up front); EUR UNKNOWN (claude.com/it quotes USD excl. taxes, C-MI03-3) | Opaque; exact Pro window set UNKNOWN (MI-04 §4) | NOT ESTIMABLE | YES-conditional (disable usage credits) |
| Anthropic Max | $100/mo; EUR UNKNOWN | Max = 5× Pro per 5h and per week (relative only); 5h+weekly all-models; separate Fable weekly pool; monthly API credits are a **separate** pool | NOT ESTIMABLE | YES-conditional |
| Anthropic Ultra | $200/mo; EUR UNKNOWN | Verified Ultra: **no 5h limit**, weekly applies; multiplier vs Pro UNKNOWN | NOT ESTIMABLE | YES-conditional |
| Anthropic Team/Enterprise | Team $20–25/seat ($100–125 Premium); Enterprise $20/seat+usage, min 20 seats; EUR UNKNOWN | As Pro/Max family per seat tier (MI-02/MI-03) | NOT ESTIMABLE | YES-conditional (same toggle family) |
| GitHub Copilot Pro/Pro+/Max | $10/$39/$100 USD; annual UNKNOWN; EUR UNKNOWN | 1,500 / 7,000 / 20,000 AI credits/mo (base+flex), 1 cr = $0.01; monthly fixed reset 00:00 UTC 1st, **no rollover** (MI-04 §8b) | NOT ESTIMABLE (per-model $/token rates not retrieved; borrowing other catalogs forbidden, MI-05 §5) | UNKNOWN ($0-budget hard-stop not stated; bill-after-occurs lag documented) |
| Z.ai GLM Lite/Pro/Max | "from $18/mo" entry only; per-tier USD UNKNOWN; EUR UNKNOWN | Credits Lite 2,000/5h+10,000/wk; Pro 12,000+60,000; Max 28,000+140,000; formula cr=(in·m_in+cached·m_c+out·m_out)/10,000; off-peak 50% (MI-04 §7) | SCENARIO (MI-05 §5): GLM-5.3-Flash T-shape Lite 762/5h·3,810/wk, Pro 4,571·22,857, Max 10,667·53,333; GLM-5.3 T-shape ≈1/6 of Flash. Off-peak ×2 | UNKNOWN (Credits Pack exists; fallback order/toggle not stated) |
| Kimi Plus/Pro/Max/Ultra | MI-02 local: list $19/$39/$99/$199 (annual $180/$372/$948/$1908), promo $15/$31/$79/$159 — **conflict flagged**, amounts not re-rendered 2026-12-14 (MI-03 §3); EUR UNKNOWN, Extra-Usage wallet RMB | Shared monthly credit pool across membership+Kimi Code; per-tier credit totals UNKNOWN. New plans: rolling 5h only, weekly removed; legacy: +7d weekly (cohort-dependent, MI-04 C6). K3.1 Pro/K3 from Plus; 1M/HighSpeed from Pro; Go tier no coding quota | NOT ESTIMABLE (MI-05 §6) | YES-conditional (Extra Usage toggle OFF; monthly cap off by default is insufficient alone) |
| MiniMax M Plan Go/Explore/Build/Scale | Prices UNKNOWN (shell only, MI-03 §4) | Multipliers 1×/3×/7.5×/11.5× only; absolute limits UNKNOWN. Scale weekly-only; on Go/Explore/Build flagship models count weekly-only | NOT ESTIMABLE | UNKNOWN (no mechanism retrieved) |
| DeepSeek (no subscription) | API PAYG USD only (flash $0.15/$0.60, pro $0.66/$1.98 per 1M, MI-02) | No consumer subscription found | PAYG arithmetic only, authorizes nothing (MI-05 §5: flash ≈654 T-req per $1) | n/a — pay-per-use is spend by definition; not a subscription scenario |
| Cursor → X Subscription | MI-02 local: cursor.com/pricing redirects to grok.com; X Free $0/Plus $8/Premium $30/Super $100/Ultra $200 (annual excl. tax); legacy Pro $20 etc. existing customers only. EUR UNKNOWN; NOT RUN in MI-03 §4 | Not retrieved to MI-04 contract standard → UNKNOWN | NOT ESTIMABLE | UNKNOWN |

Free routes (applies across scenarios, never a capacity pillar): OpenCode
$0 routes (subq-savant-1.4-free, iceman-contributor-free, beam-contributor,
muse-ember-1.1-free limited-time) and Command Code free models
(glyph-cluster:free 1000/day, crux 400/day, flint 1000/day, beam 1000/day —
published daily counts are OFFICIAL_LIMITs *for those models only*, MI-05 §1).
Where `monthlyUsd=null` (`plan-allowances.json:206-239`) ceilings are
UNVERIFIED, **not unlimited**; several carry `limited_regions=true` → Italy
availability UNKNOWN (MI-06/MI-07 §3d). muse-ember-1.1-free was free-until-
Dec-15 on Command Code (MI-06). Free capacity is NOT ESTIMABLE in MI-05 §2b/§6
(division by an unpublished/zero quantity) and no scenario below depends on it.

## 3. Role coverage — PROVISIONAL (MI-10 artifact absent)

MI-10 (`2026-12-14-mi10-*`) confirmed absent at drafting. Coverage is derived
from threshold-policy roles (MI-01 §2) × MI-07 wire/registry caps and marked
**PROVISIONAL** throughout; MI-10, when present, supersedes this section.

Role floors: scout 200000 ctx / 16000 out / low / no-reasoning; developer
200000/32768/medium/no-reasoning; tests-expert, reviewer, oracle, architect,
security, debugger, verifier, sre, release 200000/32768/high/reasoning;
researcher, market-researcher, marketing-strategist 272000/32768/high/
reasoning; summarizer 128000/8000/low/no-reasoning. floorRoles = developer,
tests-expert, reviewer, oracle, security, verifier.

| Route family | Context vs floors | Output vs floors | Effort-map fit (MI-07) | Provisional verdict |
|---|---|---|---|---|
| cliproxyapi (any plan behind it) | Cache ctx varies (~200 rows, per-id NOT RUN, MI-07 §4) | **Wire 16384 < 32768** for every floorRole and every 32768 role; scout 16000 and summarizer 8000 nominally ≤16384. Registered 128000 on some gpt-* rows is a catalog claim, wire admission UNKNOWN (C-WIRE) — never substitute registered for wire | Cache maps per-row, long tail UNKNOWN | **No floorRole wire-satisfied on cliproxyapi** (hard fact, plan-independent). Scout/summarizer nominal only — generation budgets NOT ENFORCEABLE, so 16000 is not a guaranteed cap |
| opencode-go direct (Go/Plus/Teams pool) | Most visible rows ctx 1,000,000–1,048,576 ≥272000 ✓; grok-4.7 500000 ✓; iceman-contributor-free 262144 <272000 ✗ researcher | Registered maxTokens 65536–524288 on visible rows ≥32768 ✓ nominal (wire = registered clamped to room, MI-07 §1) | deepseek-v4.1-flash low/high/max (scout low mappable); deepseek-v4-pro high/max only (scout low unmappable — hidden, not "low"); glm-5.3/-flash low/high/max; claude-haiku-5-5 (via Go) xhigh/max only | Researcher+floorRoles nominally coverable on direct Go models with ctx≥272000 and a high/max map. Scout needs a low-mapped model (flash/glm family), not v4-pro/haiku-5-5 via Go. Applied effort UNKNOWN everywhere |
| openai-codex native (Plus/Pro) | ctx 272000 (8 ids) = researcher floor exactly ✓ nominal; 500000 (6.1-sol/terra, 6.2-sol) ✓; none <200000 in retrieved set | reg 128000 ≥32768 ✓ nominal | minimal→low…max on most; off→none only luna/sol/6.1-terra | Nominally covers all context/output floors; **effort delivery caveat**: mid-thread `configuration_update` under-applies above medium on GPT-6 Codex backend (MI-09 §1, Class A; upstream #47843 still Open, Pi #12361 request-shape fixed). High-effort roles are only as good as initial-selection pinning |
| anthropic native (Pro/Max/Ultra) | 1M ctx (12 ids) ✓ incl. 272000; older 200k ids (haiku-4-5, opus-4-5 families) = 200000 ✓ developer-class, ✗ researcher | reg 128000 (1M ids) / 64000 (200k ids) ≥32768 ✓ nominal | fable xhigh/max; haiku-5-5 low…max; opus-4-6/sonnet-4-6 max only; others xhigh/max | Nominal coverage strong on current ids; reliability caveat is harness-level (MI-09 §2 Anthropic postmortem: Claude Code defaults/prompt/cache bugs Mar–Apr 2026, API unaffected, all resolved) — not a model disqualification, a warning that harness defaults can silently mask model quality |
| google native (AI plans / Antigravity entitlement ≠ API route) | Default ctx 1048576 ✓; robotics-er-2-preview 131072 ✗ all but summarizer | reg 65536 default, 32768 (argon/carbon) ≥32768 nominal ✓ | argon/carbon low/medium/high only; most others minimal..high or low..high; deep-research/2.5 ids: no map (UNKNOWN) | Nominal coverage except robotics preview; **argon excluded from durable coverage** (deprecated eff. 2026-12-15 → carbon). Entitlement: Antigravity quota is per-account opaque (MI-04 §5); API-route coverage ≠ Antigravity-plan coverage — keep layers separate |
| Command Code Provider API (GOAT+) | Registry ctx per model not extracted to MI-07 standard → UNKNOWN per id | UNKNOWN per id (registry truncated in MI-06) | UNKNOWN | **Cannot claim coverage.** Provider-API access itself is documented from GOAT up (MI-02/MI-04 §2); role fit needs MI-10/MI-07 extraction |
| Z.ai GLM (Lite/Pro/Max) | Per-model ctx not in MI-04/MI-07 retrieved set → UNKNOWN | UNKNOWN | UNKNOWN | Cannot claim coverage from retrieved evidence; capacity is estimable (§2) but role fit is not |
| Copilot / Kimi / MiniMax plans | ctx UNKNOWN in retrieved set | UNKNOWN | UNKNOWN | Cannot claim coverage; opaque or multiplier-only contracts (MI-04 §6/§8) |

Cross-cutting: applied/delivered effort is UNKNOWN for **every** route
(MI-07 §2, MI-09 §1: local verdict `verified 0 | clamped 0 | unknown 159`).
Effort-map presence proves a requested level can be *sent* (post-clamp
observability only), never that it was *applied*. Scout's pinned low/no-
reasoning (MI-01 D2) also means "covers scout" requires a model whose map
actually exposes low/off — several high-end models (v4-pro, haiku-5-5 via Go,
fable xhigh/max-only) structurally cannot serve pinned scout as-is.

## 4. Quality / speed evidence (MI-08) — inside pinned configs only

No cross-benchmark average is computed; effort labels are vendor-defined
and same-label cross-vendor deltas are Grade B at best (MI-08 §12). Local
speed/TTFT: `model-observations.json` NOT RUN-current (MI-01 §1: IDs 18-19
`NOT RUN (no bounded probe)`); MI-09 §6 retrieved AA methodology definitions
only, no per-route latency values. Speed claims below are benchmark-harness
values, not Pi-route measurements.

- **Top coding/reasoning tier (vendor-harness dependent):** AA Index v5.0.2
  max — Claude Fable 5.2: 65 (41.9 min/task, $26.54/task, in MI-08 §1 table
  cost/task as retrieved) vs GPT-6.3 Astra: 64 (12.5 min, $6.13/task).
  Terminal-Bench 4.1 official board (model+agent systems, Grade B):
  GPT-6.3 Astra+Codex 68.2%±2.1 vs Fable 5.2+Claude Code 65.8%±2.8 vs
  Gemini 4 Carbon+Antigravity CLI (high) 64.5%±3.2. LiveBench 2.0:
  Gemini 4 Neon 87.4 overall, GPT-6.3 Astra 85.0, Fable 5.2 (xhigh) 84.9 —
  but cost/success $2.654 / $2.757 / $9.850. Vals v2.3 ranks Astra #1
  (71.74%), Fable #2 (70.35%); Epoch ECI ranks Fable first among retrieved
  rows (172.35) — ranking flips across composites are expected (MI-08 C-C),
  not contradictions to resolve by averaging.
- **Efficient tier:** DeepSeek V4.1 Flash 1017 — LiveBench overall 70.3,
  cost/success $0.195; Vals 59.70% at $0.66/test; Terminal-Bench 38.5%±3.8
  (max+Claude Code). Muse Ember 1.1 — LiveBench 69.9 at $0.036/success,
  Arena "EFFICIENT frontier" pick (index value UNKNOWN, below top-15);
  Terminal-Bench 47.3%±3.6. GPT-6 Luna — LiveBench 60.4 at $0.132/success,
  Terminal-Bench only 15.2%±2.7 (max+Codex): cheap ≠ capable at max effort.
  GLM-5.4 — LiveBench 68.2, Terminal-Bench 44.2%±3.4 (max+Claude Code).
- **Weak/atypical rows (do not generalize):** DeepSeek V4 Pro 0813
  Terminal-Bench 6.7%±2.5 (max+Claude Code) and Kimi K3 23.0%±3.7 sit far
  below their LiveBench reasoning scores — harness/config sensitivity is
  itself the finding (MI-08 C-A: AA-run vs official-board deltas differ by
  harness/effort; never subtract).
- **Review family: UNKNOWN from external benchmarks** (MI-08 §10: no
  retrieved benchmark measures independent review quality; AA CritPt/HLE
  and LiveBench Reasoning measure reasoning, not review). **Security for
  safeguarded products: UNKNOWN** — Anthropic cyber rows are Mythos 5.2
  *without* safeguards (MI-08 C-D); reading them as Fable 5.2 product
  evidence is a category error. **Long-context recall at length: UNKNOWN**
  (windows retrieved, recall scores not; NoLiMa Class B, MI-09 §4: 11/13
  2025-era models <50% of short baseline at 32K without lexical overlap).
- Reliability overlay (MI-09): effort under-delivery mid-thread on GPT-6
  Codex backend (Class A); `tool_choice:"auto"`-only spec on Muse family
  with a local HTTP-400 chain on `opencode-go/muse-ember-1.1-free` (Class
  A+D); malformed-tool-call anecdotes are Class C single-reporter
  (Opus 4.7 #61367, Opus 4.8 #64235 — different signatures/dates, closed
  without retrieved root cause) and become **no** routing decision.

## 5. Scenarios (no budget increase assumed; no purchase recommended)

Constraint applied to all: scenarios must be satisfiable at spend ≤ current
actual spend — which is **UNKNOWN** (§1). Therefore price-based elimination
below uses *relative vendor list/headlines only*, and a scenario is
satisfiable-in-principle only if its list total could fit an operator-
confirmed envelope the operator has not yet evidenced. Marking any scenario
"within current spend" today would fabricate the denominator. Each scenario
names its falsifier (the evidence that would kill it).

### A. Existing-only (zero new recurring commitments)
- **Composition:** whatever is already held per §1 (tiers UNKNOWN), plus
  $0 free routes as unverified fallbacks only. No new plan assumed.
- **Gains:** zero extra-spend risk *if* conditional toggles verified off
  (all NOT RUN); no switching cost. **Loses:** Anthropic native route is
  locally expired-OAuth (MI-03 §5) until re-authenticated — that family's
  coverage in §3 is nominal, not currently reachable natively; Go tier
  (Go vs Plus) unknown, so shared-pool capacity is either the $100-class or
  $200-class exclusive equivalents and cannot be pinned.
- **Falsifier:** dated plan-detector + invoice set showing a held tier is
  lapsed/expired or a Go pool is exhausted at current mix (needs
  operator-authenticated quota reads — the only input `quotaVerdict` may
  consume, MI-05 §7).

### B. Minimum recurring cost (cheapest *proven-usable* coding pool)
- **Composition:** OpenCode Go at $12.20/mo consumer incl-VAT headline
  ($10 base; $9/mo vendor-stated on 12-mo pre-tax term) **or** Google AI
  Plus 4.99 EUR/mo headline if Antigravity-only work suffices. Command Code
  Go ($1+fee) is *excluded* despite lowest list: included allowance pays $0
  of Provider API (MI-04 §2) and zero-spend is NO — cheapest list ≠ cheapest
  usable capacity. Copilot Free $0 / X Free $0 exist (MI-02) but included
  Pi-usable capacity is UNKNOWN, so they cannot anchor a minimum-cost
  *coding* claim.
- **Gains/loses (vs A):** gains a documented Pi-validated shared pool
  (OpenCode explicitly validated in Pi, MI-02) with OFFICIAL_LIMIT windows;
  loses Google-Plus-style EUR simplicity only if Go chosen (USD-symbol
  billing, EUR total UNKNOWN). Marginal benefit of Go-over-Plus-headline is
  *provability*, not volume: Plus opaque (NOT ESTIMABLE) vs Go estimable.
- **Falsifier:** Italy EUR checkout for Go rendering materially above the
  $12.20 headline, or Console per-model equivalents (not retrieved, MI-04
  §12) shrinking after a catalog change.

### C. Balanced coding + research
- **Composition (conditional):** one estimable coding pool (Go-class,
  §5-B) for developer/tests/scout/summarizer volume + one 272k-context
  research-capable route for researcher/market roles. On retrieved
  evidence the research leg is satisfiable *nominally* by direct Go models
  ctx≥272000 (most visible rows 1M), by openai-codex 272000/500000 ids, or
  by anthropic 1M ids (§3) — i.e. research coverage may not require a
  second subscription at all if the held pools include those routes;
  Google AI Pro (21.99 EUR headline) is the EUR-priced alternative for an
  Antigravity-centric research workflow, with opaque capacity.
- **Gains/loses:** gains researcher-floor context without assuming a second
  pool; loses nothing measurable until MI-10 confirms effort-map fit per
  role (researcher = high/reasoning; v4-pro high/max ✓, flash low/high/max
  ✓ high). **Concentration warning:** if both legs ride the *same* Go
  shared pool, research bursts consume coding allowance (one pool, §0-4) —
  balanced-on-paper, coupled-in-fact. A second, independent pool (different
  billing domain) is the only structural de-coupling, at unknown EUR cost.
- **Falsifier:** MI-10 showing researcher-assigned models lack ctx≥272000
  *and* a high map on the held routes, or NoLiMa-class degradation evidence
  on the specific held models at 272k (currently UNKNOWN, MI-08 §10).

### D. Maximum useful capacity within current spend
- **Blocked as stated:** current spend UNKNOWN (§1) → no optimization is
  computable. What can be said without inventing the envelope:
  - Within the Go family, Go Plus equivalents are 2× Go on MI-06 rows at
    4× list ($48.80 vs $12.20 incl-VAT) — capacity-per-list-dollar *falls*;
    recommending Plus "for credits alone" is prohibited by ticket rule and
    by this arithmetic.
  - Z.ai credit ladders are steep (Max = 14× Lite weekly credits, MI-04 §7)
    but per-tier prices UNKNOWN → capacity-per-dollar uncomputable.
  - Command Code Max 20x ($300 cr) vs GOAT ($100 usage-value class): more
    credits, worse dollars-per-credit at full-allowance reading, and
    zero-spend NO at every tier — capacity bought there carries billing risk
    the Go family contractually avoids (conditional YES).
  - Copilot pools are generous in credits (20,000 Max) but monthly-no-
    rollover forfeits unused capacity (MI-04 §8b) — headline credits overstate
    usable capacity for bursty workloads.
- **Useful-capacity definition used:** estimable (OFFICIAL_LIMIT-backed)
  requests at host-like T-shapes (MI-05), not vendor V-shapes (host costs
  ≈2.7× vendor shape per flash request, MI-05 §2a/C2). On that definition
  the *within-envelope* winner cannot be named until the envelope (actual
  EUR/USD spend) and Console equivalents are evidenced.
- **Falsifier/settler:** operator invoice set (§1) + authenticated Console
  Go table (MI-04 §12). Until then D is a research question, not a ranking.

### E. High-quality review / architecture
- **Composition (conditional):** routes carrying top-tier models per MI-08
  §4 — Fable 5.2-class (Anthropic Max/Ultra pools) or GPT-6.3-Astra-class
  (OpenAI Pro pools) — for reviewer/oracle/architect/security/verifier
  high-reasoning roles, with volume work staying on cheaper pools.
- **Honest limits:** (1) *review quality itself is UNKNOWN* externally
  (MI-08 §10) — top coding/reasoning scores do not evidence defect-finding;
  local coverage is the taxonomy's single COVERED row at n=1/case (MI-08
  §11, MI-09 §4). (2) Capacity on both pools is opaque/NOT ESTIMABLE, so
  "how much review traffic fits" has no official answer. (3) Cost/task in
  benchmarks is 1-2 orders above efficient-tier models (Fable AA $26.54/
  task vs Astra $6.13 at max; LiveBench cost/success Fable $9.850 vs Flash
  $0.195) — benchmark cost is *not* subscription cost, but it signals
  consumption rate against opaque quotas. (4) Effort labels differ by
  vendor; Astra "max" under-delivery mid-thread is documented (MI-09 §1).
- **Gains/loses:** gains the strongest retrieved coding/reasoning evidence
  for the hardest roles; loses capacity provability and possibly volume
  (opaque pools, separate Fable weekly carve-out, MI-04 §4). Marginal
  benefit over efficient-tier models *for review specifically* is
  unproven — that is the grilling point, not a footnote.
- **Falsifier:** a local versioned review suite (per MI-08 §13(5)) showing
  efficient-tier models match top-tier on held review tasks, or MI-10
  effort-delivery evidence showing selected high effort not applied.

### F. Optional alternatives (each: replaces / gains / loses / marginal benefit)

| Alternative | Replaces (in A–E) | Gains | Loses | Marginal benefit (verdict) |
|---|---|---|---|---|
| OpenCode Go Plus ($48.80 incl-VAT headline) | Go leg of B/C | 2× exclusive equivalents on MI-06 rows; same switches (conditional zero-spend); documented Pi | 4× list for 2× equivalents (worse per-$); same single-pool concentration | **Negative on credits alone** — only justified if host-shape empirical demand (MI-05 §2a) proves Go pool binds *and* EUR envelope confirmed; currently UNKNOWN |
| Google AI Pro (21.99 EUR headline) | Research leg of C (Antigravity-centric variant) | Only EUR-headline research-capable plan; 5h-refresh-until-weekly (MI-04 §5); conditional zero-spend (Overages=Never) | Opaque work-based quota (NOT ESTIMABLE); Antigravity tier/account mapping for the 8 local accounts UNKNOWN; VAT treatment UNKNOWN | Provability *decreases* vs direct-route research leg; benefit is EUR billing + Antigravity workflow fit only — operator-evidence dependent |
| Google AI Ultra (from 99.99 EUR) | Pro leg | Highest Antigravity 5h+weekly quotas (MI-04 §5) | Tier-floor pricing (actual SKU UNKNOWN); still opaque | Marginal benefit unquantifiable on retrieved evidence — largest unknown-for-unknown swap; not credit-justifiable |
| Anthropic Max→Ultra step ($100→$200) | E review leg | Removes 5h limit (verified accounts, MI-04 §4); gains weekly headroom | 2× list; weekly + Fable carve-out still bind; capacity still opaque | Benefit is burst-shape (no 5h wall), not a stated multiplier (Ultra multiplier UNKNOWN) — justified only by evidenced 5h-wall hits, which are NOT RUN locally |
| OpenAI Plus→Pro tiers ($20→$100+) | E or C leg | No 5h limit at Pro; higher API-credit allowances (MI-02) | Weekly still binds; credits ≠ quota; EUR UNKNOWN; zero-spend UNKNOWN with automatic credit draw | Tier benefit is allowance-*class* change, not a published multiple — cannot be priced per unit of capacity; do not buy for credits alone |
| Command Code GOAT ($10+fee) | Go leg of B | Rolling 5h/7d caps published; Provider API documented from GOAT; boosted per-model allowances (MI-04 §2) | **Zero-spend NO** (extra credits auto-spent first, auto-reload); credit≠$ conversion traps (C2); fee total UNKNOWN; role coverage UNKNOWN (§3) | Cheaper list than Go incl-VAT, but billing-risk profile is strictly worse; marginal benefit negative unless operator accepts auto-spend-first mechanics with eyes open |
| Z.ai Pro/Max (from $18 entry) | Coding-volume leg | Published credit formula + steep ladders; off-peak ½-rate doubles capacity (MI-05 §5) | Per-tier prices UNKNOWN; fallback/toggle UNKNOWN; role coverage UNKNOWN | Capacity-per-dollar uncomputable → no ranking possible; revisit only with tier prices + fallback contract |
| Copilot Pro+ / Max ($39/$100) | IDE-centric coding leg | Large monthly credit pools, no 5h/weekly walls; fixed monthly reset predictability | No rollover (bursts waste); per-model rates UNKNOWN (NOT ESTIMABLE); zero-spend UNKNOWN; Pi-route coverage UNKNOWN | Predictability gain is real but small vs estimability loss; marginal benefit ≤ Go leg for Pi-centric work on retrieved evidence |
| Kimi Plus+ (list/promo conflict) | Coding leg (K3/K3.1 access from Plus) | 1M-context/HighSpeed gating at Pro (MI-04 §6); conditional zero-spend toggle | Credit totals UNKNOWN; RMB wallet; cohort-dependent weekly; promo-vs-renewal UNKNOWN; Kimi K3 benchmark rows weak/mixed (MI-08 §4) | Cannot price capacity; treat as UNKNOWN-cost exploratory only |
| MiniMax M Scale (11.5×) | Flagship-model leg | Weekly-only metering on Scale (no 5h wall for scaled models) | Prices/limits/resets all UNKNOWN | Multiplier without a base is not a capacity claim — excluded from ranking |

## 6. Cross-cutting economics

- **Provider independence vs billing concentration are different axes.**
  OpenCode Go gives *model* diversity (DeepSeek, GLM, GPT, Claude, Grok,
  Kimi, Hy, Qwen families in one catalog, MI-06) behind *one* billing
  domain: a single exhausted pool (or a single account incident) removes
  all of them together — model independence, billing monoculture. Native
  OpenAI/Anthropic/Google pools are single-vendor in both senses but
  independent *of each other*. Command Code and Z.ai sit between:
  multi-model catalogs, single credit pools. No scenario above achieves
  billing-domain independence without ≥2 domains, which current-spend
  UNKNOWN (§1) cannot price.
- **Shared-quota concentration ranking (worst first, retrieved contracts):**
  OpenCode Go (all paid models, one $ pool) ≈ OpenAI Codex+Work (one opaque
  pool + shared credit balance) ≈ Anthropic Claude+Code (one pool, Fable
  carve-out softens premium contention) > Command Code (one credit pool,
  extra credits auto-first) ≈ Z.ai (one credit pool, 5h+weekly dual-meter)
  > Kimi (one monthly pool across membership+Code+all devices) >
  Antigravity (per-account; 8 local accounts may already de-concentrate —
  UNKNOWN per-account tiers) > Copilot (one monthly pool, but no sub-monthly
  walls to collide with). Go Teams is the structural exception: per-member
  pools de-concentrate by construction.
- **Free-route availability** is real but thin: published daily counts on
  four Command Code free models (OFFICIAL_LIMIT for those models only),
  $0 OpenCode routes with UNVERIFIED ceilings and `limited_regions` Italy
  UNKNOWN, one limited-time free model expiring 2026-12-15 (MI-06). Free
  routes are shock absorbers/fallbacks in every scenario, pillars in none.
- **Zero-extra-spend safety ranking (MI-04 §10):** conditional-YES domains
  (OpenCode Go with Use-balance OFF + $0 Budget; Anthropic with usage
  credits disabled; Antigravity Overages=Never; Kimi toggle OFF) strictly
  dominate NO (Command Code, auto-spend-first) and UNKNOWN (OpenAI,
  Z.ai, MiniMax, Copilot) for any portfolio whose operator has not verified
  account states. Pin: Go Teams defaults Use-balance **ON** — the one
  conditional-YES domain that starts unsafe (MI-04 §1).
- **Deprecation churn tax:** argon (eff. 2026-12-15), glm-5.2 on OpenCode
  Go only (410), mimo-v2.5→v2.6 families, beam-free→beam-contributor
  (MI-06) — any portfolio hard-coding a single model id per role accrues
  silent re-routing risk. Scenario E's top-tier legs are the most exposed
  (fastest-moving flagships, MI-08 release dates Sep–Dec 2026).

## 7. Unknowns / conflicts / what would settle them

Unknown: operator held tiers + actual paid prices + actual recurring total
(§1); Italy EUR incl-VAT totals for all non-Google plans and Google VAT
treatment (MI-03 §3); OpenCode Console per-model equivalents current table
(MI-04 §12); Command Code fee totals, MOAT contract, full per-model table;
Z.ai per-tier prices + Credits-Pack fallback order; Kimi credit totals +
renewal price; MiniMax prices/limits/resets; Copilot per-model rates +
$0 hard-stop; OpenAI/Anthropic/Antigravity token capacities (opaque by
design — may settle only as vendor publishes numbers); all account toggle/
balance states (NOT RUN); Italy availability of `limited_regions` models;
per-route applied effort, latency percentiles, cache-hit rates (MI-09 §9);
MI-10 role-fit verdicts (artifact absent); review/security/long-context
quality for safeguarded headline products (MI-08 §10).

Conflicts carried (not resolved here): Go shared-pool semantics vs local
matrix (MI-04 C1, publisher governs); Command Code credit≠$1 (MI-04 §0/C2);
OpenAI IT-page-no-amounts vs USD Help list vs EEA-EUR multicurrency
(MI-03 C-MI03-2); Kimi promo-vs-list under plan rename (MI-03 C-MI03-5);
Cursor→X migration (MI-02/MI-03 §4 NOT RUN); Google Ultra "from" floor
(C-MI03-6); cliproxyapi registered-vs-wire maxTokens (MI-07 C-WIRE);
OpenAI native-1.05M vs Pi-registry-272k/500k ctx (MI-07 C-CTX-OAI, Pi
registry governs the Pi route); AA-vs-official Terminal-Bench harness
deltas and composite rank flips (MI-08 C-A/C-C); Pi effort fix vs still-open
upstream #47843 (MI-09 §9); Antigravity local "daily cap" uncorroborated
(MI-04 C4).

Would settle (operator/authorized only, none performed here): (1) invoice/
receipt exports + dated plan-detector run per held subscription;
(ii) authenticated Console Go per-model table and Italy checkouts for any
plan the operator actively considers; (iii) account-state reads for the
four conditional-YES toggles and all balances/auto-reloads; (iv) MI-10
artifact superseding §3; (v) per-request usage export joining
request_id→tokens+sent-effort (MI-05 §9, ≥10 sessions for any margin);
(vi) a local versioned review/debugging/retrieval/long-context suite
(MI-08 §13(5)) — the only evidence class that can convert scenario E from
benchmark inference to measured fit.

Sources (all retrieved 2026-12-14 via MI-01..MI-09; this ticket retrieved
nothing new): MI-01 `2026-12-14-mi01-decision-ledger.md` (D1,D2,D6,D14,G1);
MI-02 `2026-12-14-mi02-italy-subscription-inventory.md`; MI-03
`2026-12-14-mi03-italy-pricing.md` (EUR/USD lists, §5 held-status, conflicts
C-MI03-1..6); MI-04 `2026-12-14-mi04-quota-contracts.md` (§0-§10, C1-C7);
MI-05 `2026-12-14-mi05-capacity-estimates.md` (§1-§9); MI-06
`2026-12-14-mi06-model-discovery.md`; MI-07
`2026-12-14-mi07-route-capability.md` (§1-§6); MI-08
`2026-12-14-mi08-benchmarks.md` (§1-§13); MI-09
`2026-12-14-mi09-reliability.md` (§1-§9). Local evidence:
`references/threshold-policy.json` (capturedAt 2026-11-29),
`references/plan-allowances.json` (capturedAt 2026-11-22, lines per MI-03 §5).
Skipped: new web retrieval (none genuinely needed beyond MI-01..MI-09 primaries)
and MI-10 (artifact absent — §3 provisional); risk: §3 coverage and §5-D
ranking stay provisional until MI-10 and operator spend evidence land.

{"ticket": "MI-11 #283 (map #272)", "sources": ["references/research/2026-12-14-mi01-decision-ledger.md", "references/research/2026-12-14-mi02-italy-subscription-inventory.md", "references/research/2026-12-14-mi03-italy-pricing.md", "references/research/2026-12-14-mi04-quota-contracts.md", "references/research/2026-12-14-mi05-capacity-estimates.md", "references/research/2026-12-14-mi06-model-discovery.md", "references/research/2026-12-14-mi07-route-capability.md", "references/research/2026-12-14-mi08-benchmarks.md", "references/research/2026-12-14-mi09-reliability.md", "references/threshold-policy.json", "references/plan-allowances.json"], "unknown_fields": ["Operator held tiers and actual paid prices per subscription; actual recurring total (MI-03 §5, §1)", "Italy EUR checkout incl. VAT for OpenAI/Anthropic/OpenCode-EUR/Command Code incl. fee/Z.ai per-tier/Kimi/MiniMax/Copilot/Cursor-X; Google VAT treatment and annual terms (MI-03 §3)", "OpenCode Go current Console per-model exclusive-equivalent table beyond MI-06 rows (MI-04 §12)", "MI-10 role-fit artifact (absent at drafting; §3 provisional from threshold-policy × MI-07 wire/registry caps)", "Per-route applied effort, latency percentiles, cache-hit rates (MI-07 §2, MI-09 §9)", "Review-quality, safeguarded-product security, long-context recall for headline models (MI-08 §10)", "Italy availability for limited_regions free/catalog models (MI-06/MI-07)", "All account-level toggle/balance/auto-reload states (NOT RUN, MI-04 §10) and opaque-plan token capacities (OpenAI/Anthropic/Antigravity/Kimi/MiniMax, MI-05 §6)"], "conflicts": ["OpenCode Go one shared pool vs local plan-quota-matrix per-model allowances (MI-04 C1; publisher governs, equivalents never summed)", "Command Code credits are usage-value units, not $1 each (MI-04 §0/C2)", "OpenAI IT page renders no amounts vs USD Help list vs EEA EUR multicurrency; EUR checkout UNKNOWN (MI-03 C-MI03-2)", "Kimi promo monthly vs list under plan rename; renewal UNKNOWN (MI-03 C-MI03-5)", "Cursor pricing redirects to grok.com / X Subscription naming (MI-02, MI-03 §4 NOT RUN)", "cliproxyapi registered maxTokens 128000/65536 vs published wire 16384 (MI-07 C-WIRE); OpenAI native 1.05M ctx vs Pi registry 272k/500k (C-CTX-OAI)", "gemini-4-argon current-in-Pi vs deprecated eff. 2026-12-15 (MI-06 C1) — carried as hard fact, excluded from durable coverage", "AA vs official Terminal-Bench harness deltas; Vals vs AA/ECI rank flips (MI-08 C-A/C-C); Pi effort fix vs still-Open upstream #47843 (MI-09 §9)"], "blocked": false, "summary": "MI-11 complete as read-only economics synthesis. Operator portfolio starts from MI-03 local evidence only: opencode-go 1 local account (tier UNKNOWN), openai-codex 1 account recorded Plus 2026-12-09 (stale, not re-detected), anthropic native OAuth expired 2026-10-31 (plan UNKNOWN), google-antigravity 8 accounts (tiers UNKNOWN), command-code 0; actual paid prices and recurring total UNKNOWN — no holdings invented, no USD→EUR conversions. Italy alternatives compared on labelled effective monthly (Google EUR headlines 4.99/21.99/from-99.99 VAT UNKNOWN; OpenCode $12.20/$48.80 incl-22%-VAT USD-symbol headlines, $9/$36 12-mo pre-tax vendor-stated; rest USD list, EUR UNKNOWN), OFFICIAL_LIMIT-only included usage (Go one shared pool 20/50/100 windows, equivalents never summed; Command rolling credit caps not $1=1cr; Z.ai credit ladders+formula; Copilot monthly no-rollover credits; OpenAI/Anthropic/Antigravity/Kimi/MiniMax opaque NOT ESTIMABLE), MI-05-labelled scenario/empirical capacity, provisional role coverage (MI-10 absent: cliproxyapi wire 16384 <32768 floorRoles plan-independent, thresholds ADVISORY, generation budgets NOT ENFORCEABLE, scout low/no-reasoning pinned, applied effort UNKNOWN), MI-08 quality/speed inside pinned configs only (review/security/long-context UNKNOWN), provider-independence vs single-pool billing concentration, free routes UNVERIFIED/not unlimited, MI-04 zero-spend (conditional-YES Go/Anthropic/Antigravity/Kimi — Teams defaults ON; NO Command Code; UNKNOWN OpenAI/Z.ai/MiniMax/Copilot). Scenarios A existing-only, B minimum recurring (Go-class provable pool; Command Go excluded $0 Provider-API), C balanced coding+research (272k leg may need no second subscription; same-pool coupling warned), D maximum-within-current-spend BLOCKED numerically by UNKNOWN actual spend (relative findings only; Go Plus 4x list for 2x equivalents rejected for credits alone), E high-quality review/architecture (top benchmarks but review quality itself UNKNOWN), F optional alternatives table each replaces/gains/loses/marginal-benefit. No purchase recommended, no budget increase assumed, gemini-4-argon deprecated eff. 2026-12-15 excluded from durable routes. Skipped: new web retrieval (MI-01..MI-09 primaries sufficient) and MI-10 (absent); risk: §3 provisional and §5-D unrankable until operator invoices + MI-10 land."}