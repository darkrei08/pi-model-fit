# MI-04 — Subscription quota and allowance contracts

Date/access for every external claim below: 2026-12-14. Map #272,
ticket #276. Method: direct retrieval (Firecrawl scrape, HTTP 200) of the
publisher pages listed in section 10, plus local evidence labelled as such.
No purchase, no checkout, no paid inference or probe, no account read, no
route/setting/credential/billing/publishing change. Snippets were used only
to locate pages; every external factual claim below rests on a retrieved
page body. Anything not on a retrieved page is `UNKNOWN (reason)` or
`NOT RUN`, never estimated.

## 0. Corrective semantics enforced throughout

- **OpenCode Go:** a per-model "monthly limit" dollar figure is an
  *exclusive-model equivalent on the one shared allowance* ("how much usage
  your plan covers if you use only that model over the month"; "$1.50 on a
  $15-limit model uses 10% of your monthly allowance. So does $6 on a $60
  limit"). Per-model figures are **never additive**. Source: OpenCode,
  https://opencode.ai/docs/console/go , section "Usage limits" (retrieved
  2026-12-14). This supersedes the local-evidence reading in plan-quota-
  matrix.md:11,16 (see section 9, conflict C1).
- **Command Code:** credit value is **not** 1 credit = $1 of API-dollar
  usage in general. On Go/GOAT/Pro credits are usage-value units with
  per-model allowances: a full-allowance model draws $1 of usage per credit,
  lower-allowance models draw proportionally more credits per dollar
  (official example: GOAT allows 14 credits/5h and 35/7d, "worth up to
  $20/$50 of usage on a $100 model like Ling 3.1 Flash, or $14/$35 on a $70
  model like GLM-5.2"). Sources: Command Code,
  https://commandcode.ai/docs/resources/usage-limits and
  https://commandcode.ai/docs/resources/pricing-limits (retrieved
  2026-12-14). Never assume 1 credit = $1.

Local evidence baseline (not 2026-12-14 retrieval, cited as `path:line`):
`references/plan-allowances.json` (capturedAt 2026-11-22; command-code block
evidenceRefreshedAt 2026-12-11, line 406; per-model monthlyUsd examples at
lines 61, 85, 103, 127, 146, 160, 173, 187, 250; free routes monthlyUsd=null
at lines 206, 217, 228, 239; windows {5h:0.2, week:0.5, month:1} at lines
50-53 and 400-403; command-code note at line 410), and
`references/plan-quota-matrix.md:11-16` (domain table). Local evidence is
used below only where it still agrees with, or is explicitly corrected by,
the retrieved 2026-12-14 primary page.

## 1. OpenCode Go — Go $10/mo, Go Plus $40/mo, Go Teams $20/member/mo

Primary: OpenCode, https://opencode.ai/docs/console/go (retrieved
2026-12-14); billing/auto-recharge:
https://opencode.ai/docs/console/billing ; budgets:
https://opencode.ai/docs/console/budgets (all retrieved 2026-12-14).

- **Billing domain / pool identity:** one dollar-metered Go subscription per
  workspace/member. Local evidence: native `opencode-go` and CLIProxyAPI
  prefix `go` share one API key (plan-allowances.json:58, from 2026-11-22).
- **Entitlement type:** subscription dollar allowance, metered in dollars at
  per-model token prices (same token prices on Go, Go Plus, Go Teams;
  decision/embedding models at list price, monthly limit = plan price:
  $10/$40, Teams $15).
- **Included allowance + unit:** one **shared** allowance across all paid Go
  models. Each model's published monthly dollar figure is the
  exclusive-model equivalent (corrective above), not a separate bucket.
  Go Teams: each member has their own allowance across models, "$5/month
  higher than Go on every model".
- **Windows:** 5-hour = 20% of the monthly allowance; weekly = 50%;
  monthly = 100%. Matches local plan-allowances.json:50-53 (2026-11-22),
  still valid as percentages.
- **Reset semantics:** 5-hour **rolling** — window starts at first use of
  the allowance, lasts five hours. Weekly **fixed** — resets Monday
  00:00 UTC. Monthly **fixed to billing cycle** — resets every month of the
  billing cycle; longer 3/6/12-month terms do not change monthly limits.
  No daily window published on the retrieved page.
- **Shared across models/products:** yes across models ("Switching models
  draws from the same allowance"); Go Teams members each own an allowance.
- **Premium vs standard pools:** no separate premium pool on the retrieved
  page; difference is per-model price/allowance-equivalent and peak pricing
  is a Console-model property, not a pool split. Per-model monthly dollars
  as of 2026-12-14: **UNKNOWN (reason)** — the retrieved docs page states
  the exclusive-equivalent rule and examples but does not print the current
  per-model table; that table lives on the Console Go page, not retrieved
  here. Local 2026-11-22 figures (e.g. DeepSeek V4.1 Flash $100 at
  plan-allowances.json:61, DeepSeek V4 Pro $15 at :85) are stale local
  evidence and must not be read as separate additive buckets.
- **Extra-usage fallback:** opt-in **Use balance**: when enabled, Go falls
  back to the prepaid Console pay-as-you-go balance after any limit instead
  of blocking. **Go Teams starts with Use balance ON.** Balance never goes
  negative; paid requests fail HTTP 402 at $0 balance. Auto-recharge is a
  separate optional rule (threshold + amount, charges default payment
  method, turns off if a charge fails; processing fee 4.6% + $0.31).
- **Zero-extra-spend provable: YES (contract-level, conditional).** Use
  balance OFF makes Go block at the limit instead of falling back; a $0
  monthly Budget additionally blocks all spend that counts toward budgets
  (Go extra usage paid from credits counts; included Go usage does not;
  new requests fail HTTP 429, in-flight requests may finish slightly above
  the limit). Account-level state of any specific workspace: **NOT RUN**.

## 2. Command Code — Go $1, GOAT $10, Pro $20, Max 10x $100, Max 20x $200, Team

Primary: Command Code,
https://commandcode.ai/docs/resources/usage-limits ,
https://commandcode.ai/docs/resources/pricing-limits ,
https://commandcode.ai/docs/provider (retrieved 2026-12-14).

- **Billing domain / pool identity:** plan credits (+ separate extra/PAYG
  credits). Provider API from GOAT up is metered against the same plan
  credits at underlying API rates, no markup; on Go the allowance never
  pays Provider API requests (extra credits only).
- **Entitlement type:** monthly credits, measured in credit value, not
  request count ("how many requests fit inside a window depends on the
  models you run").
- **Included allowance + unit:** table from usage-limits page —
  Go: up to $10 usage (3 credits/5h, 6/7d, full-allowance models);
  GOAT: up to $100 usage value, caps 14 credits/5h and 35/7d (worth up to
  $20/$50 on a $100-allowance model, $14/$35 on a $70 model);
  Pro: up to $110 usage value, 16 credits/5h, 40/7d (up to $22/$55, or
  $16/$40 on a $70-offset model); Max 10x: $150 credits, $45/5h, $90/week;
  Max 20x: $300 credits, $90/5h, $180/week; Team Pro: $40, $12/5h, $24/week.
  Credit↔dollar value is per plan/model (corrective above): on most plans
  1 credit = $1 of model usage; on Go/GOAT/Pro it is a usage-value unit.
- **Per-model multipliers (retrieved examples):** boosted allowances —
  deepseek-v4.1-flash and glm-5.3-flash: $10 Go / $100 GOAT / $110 Pro;
  ling-3.1-flash and lingu-3.1-flash-1019: $100 GOAT / $110 Pro; glm-5.3:
  $10 Go / $70 GOAT / $80 Pro; minimax-m3: 2x usage ("every credit goes 2x
  further"). Deals auto-apply and compound with plan credit bonuses.
  Full per-model table: **UNKNOWN (reason)** — only the deal cards above
  were on the retrieved page body; the complete models table was present
  but is not reproduced here beyond retrieved values.
- **Windows / resets:** **rolling** 5-hour and 7-day windows on every plan,
  opening on first request and resetting exactly 5h/7d later ("no fixed
  clock, no calendar boundary"); monthly credits reset at the start of the
  billing cycle; usage never carries between windows; changing plan resets
  both windows fresh. No daily window except free-tier models (e.g.
  glyph-cluster:free 1000/day).
- **Shared across models/products:** yes within a plan ("all the slices add
  up to one plan"); premium models draw more credits per dollar.
- **Extra-usage fallback:** extra PAYG credits are **never capped and are
  spent first** when a window is hit ("Hit a window and you've got extra
  credits? Command Code spends those first"); they roll over and never
  expire; auto-reload can top up automatically using the saved card.
  PAYG-only accounts have no windows, gated only by balance.
- **Zero-extra-spend provable: NO from the retrieved contract.** Because
  extra credits are spent automatically first and no disable-toggle for
  that behaviour was on the retrieved pages, zero extra spend cannot be
  proven by plan terms alone; it would require a verified $0 extra balance
  with auto-reload off in the actual account — **NOT RUN**. Local evidence
  (plan-allowances.json:395-410, 2026-12-11) already excluded Go-plan
  Provider API from zero-spend for the same reason; that exclusion stands.

## 3. OpenAI — ChatGPT Plus / Pro (Codex + Work)

Primary: OpenAI Help Center,
https://help.openai.com/en/articles/20001516-managing-usage-with-gpt-6-astra-in-work-and-codex
and
https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans
(retrieved 2026-12-14).

- **Billing domain / pool identity:** one opaque subscription allowance
  shared by Codex, ChatGPT Work and other agentic features; API usage is
  billed separately at API rates (explicit on the retrieved page).
- **Entitlement type:** opaque included allowance; **no published token
  quota** (depends on model, task, context, reasoning, speed mode). Only
  estimated local-message ranges per 5h window are published (e.g. Plus:
  GPT-6 Astra 5-45, GPT-6.1 Sol 15-160, GPT-6 Sol 15-150, GPT-6 Luna
  350-3,000 local messages/5h; ranges explicitly estimates, not quotas).
- **Windows:** Plus/Business Standard: 5-hour **and** weekly, both must
  have allowance remaining. Pro 100/200/500: **no 5-hour limit**, weekly
  allowance still applies. No daily/monthly subscription window published.
- **Reset semantics:** 5-hour window starts at first Work/Codex message
  after previous window ends (rolling from first use; limit can be hit
  before 5 hours elapse). Weekly is a separate period; after a purchased
  instant reset the next weekly reset is 7 days after the first request
  following the reset. Banked/automatic/purchased resets restore allowance,
  they do not raise limits.
- **Shared pools:** Work and Codex share one allowance ("Switching models
  does not restore allowance in a shared usage pool"); Plus/Pro Codex,
  Work, Word, Excel, PowerPoint can share the same agentic allowance and
  the same credit balance. GPT-6 Pro in Chat has **separate** message
  limits (premium/chat pool distinct from Work/Codex pool).
- **Per-model multipliers:** allowance consumption varies by model and
  reasoning level; Ultrafast (Pro $500 / eligible Enterprise): 8x Standard
  rate against included usage, then 6x against credit balance. Credit rate
  card retrieved (e.g. GPT-6 Astra 250/25/1,250 credits per 1M
  input/cached/output for Word/Excel/PowerPoint) — credit-consumption
  rates, not included-allowance quotas.
- **Extra-usage fallback:** after included limits, eligible usage draws
  from paid credit balance **automatically** ("available credits can be
  used automatically"; a saved "ask me before using credits" instruction
  adds no approval step). Automatic reload (optional, min/target balance,
  monthly cap) buys credits on the default payment method and can fire
  immediately if balance is already below minimum. Purchased credits
  expire 12 months from purchase (Japan: 180 days). Balance can go
  negative from concurrent tasks.
- **Zero-extra-spend provable: UNKNOWN (no hard-stop toggle retrieved).**
  The retrieved contract documents automatic credit use and optional
  auto-reload, but no retrieved switch that guarantees a stop while a
  credit balance exists; proof would need account state (zero balance +
  auto-reload off) — **NOT RUN**. Local evidence agrees the token quota
  itself is unpublished (plan-allowances.json:290-310 block, 2026-11-22).

## 4. Anthropic — Pro / Max / Ultra

Primary: Anthropic Support,
https://support.claude.com/en/articles/11049741-what-is-the-max-plan and
https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans
(retrieved 2026-12-14).

- **Billing domain / pool identity:** one subscription allowance per
  account across Claude and Claude Code ("combined usage across both
  interfaces counts toward your limits"); monthly API credits included
  with Max/Ultra/Team are a **separate** pool that does not pay usage
  credits.
- **Entitlement type:** opaque; no token number published. Max = 5x Pro
  usage per five hours and per week (Ultra's multiplier vs Pro:
  **UNKNOWN (reason)** — the Ultra limits article was linked but not
  retrieved in this ticket).
- **Windows:** 5-hour session limit + weekly limit **across all models**;
  Max/Ultra additionally have a **separate weekly Fable limit** (premium
  carved-out pool). Verified Ultra accounts have **no 5-hour limit**
  (from the usage-credits page). Pro's exact window set: **UNKNOWN
  (reason)** — only "most paid plans" wording retrieved.
- **Reset semantics:** weekly limit resets at a **fixed account-assigned
  day/time** each week, unchanged by when usage starts or subscription
  begins; 5-hour session resets every five hours. No daily/monthly
  subscription window (monthly spend limit applies only to usage credits).
- **Extra-usage fallback:** opt-in **usage credits** at standard API rates:
  once any included limit is fully used, requests switch to PAYG on usage
  credits and continue until the monthly spend limit or balance runs out;
  monthly spending cap configurable (or "unlimited"); auto-reload optional
  (web only); usage-credit purchases expire 12 months after purchase
  (from 2026-12-07 purchases; earlier ones do not expire), non-refundable.
- **Zero-extra-spend provable: YES (contract-level, conditional).**
  Usage credits "can be disabled at any time; once disabled, you'll only
  have access to your plan's included usage." Proof needs the toggle off
  in the actual account — **NOT RUN**.

## 5. Google Antigravity (Google AI Free/Plus, AI Pro, AI Ultra)

Primary: Google,
https://antigravity.google/docs/plans (retrieved 2026-12-14).

- **Billing domain / pool identity:** per-account baseline quota; local
  evidence: gateway-managed projectId per account, a tripped daily/weekly
  cap blocks the whole account not one model
  (plan-allowances.json:380, 2026-10-31) — the "daily" part of that local
  note is **not corroborated** by the retrieved 2026-12-14 page (see C4).
- **Entitlement type:** opaque, work-based ("rate limits correlate with
  the amount of work done by the agent"; limits subject to modification).
  No prompt/token numbers published.
- **Windows:** Free and Google AI Plus: weekly only. Paid AI Pro: quota
  refreshed every 5 hours **until the weekly limit is reached**, plus a
  higher weekly rate limit. AI Ultra: highest 5-hour quota + highest
  weekly limits. Trial Pro ≠ paid Pro (lower quota, fewer models).
- **Reset semantics:** 5-hour refresh does not reset the weekly cap
  (implied by "until the weekly limit is reached"); whether the 5-hour
  window is rolling-from-first-use or fixed was **not stated** on the
  retrieved page — **UNKNOWN (reason)**. Weekly reset anchor: UNKNOWN.
- **Shared/premium pools:** Pro: frontier Gemini models within their
  "shared Gemini quota" plus paid-tier third-party models; overage
  exhaustion is evaluated "once you exhaust the baseline quota for a
  particular model". Model-group sub-pools beyond that sentence:
  **UNKNOWN (reason)** — the model-groups wording came from a search
  snippet, not a retrieved page body, and snippets are not evidence here.
- **Extra-usage fallback:** purchased AI credits (standard Gemini
  Enterprise consumption pricing) behind the **AI Credit Overages** setting:
  **Never** = wait for refresh; **Always** = automatically spend credits
  when baseline quota is exhausted, switching back on refresh. BYOK Gemini
  API key is a separate explicit configuration (local conversations only),
  not a fallback.
- **Zero-extra-spend provable: YES (contract-level, conditional)** — set
  Overages to Never. Account setting state: **NOT RUN**.

## 6. Kimi / Moonshot — membership + Kimi Code

Primary: Moonshot,
https://www.kimi.com/code/docs/en/kimi-code/membership and
https://www.kimi.com/en/help/membership/membership-extra-usage
(retrieved 2026-12-14).

- **Billing domain / pool identity:** one shared monthly credit pool
  across Kimi membership features (web/app) and Kimi Code; "all logged-in
  devices and API Keys share the same quota". Extra Usage wallet is the
  same across web/app/desktop/mobile and Kimi Code.
- **Entitlement type:** subscription credits (unit: credits consumed by
  usage); numeric per-tier credit amounts: **UNKNOWN (reason)** — the
  retrieved membership pages describe windows and sharing but do not print
  per-tier credit totals (pricing page not retrieved in this ticket).
- **Windows — new plans:** rolling 5-hour rate window only; **weekly quota
  removed** for new members. **Legacy plans:** weekly quota refreshing
  every 7 days from subscription date (unused does not roll over) plus the
  same 5-hour rolling window. Both generations share the **monthly total
  quota**: at monthly total, Kimi Code freezes until monthly reset or
  upgrade. No fixed daily window published.
- **Reset semantics:** 5-hour rolling (recovers when window rolls over);
  legacy weekly fixed to subscription-date anchor; monthly fixed to
  subscription cycle (anchor day: UNKNOWN (reason), not stated).
- **Premium vs standard:** tier-gated model access — new plans: K3.1 Pro
  and K3 from Plus, 1M context and HighSpeed from Pro; legacy: Moderate/
  Allegretto equivalents. Go tier (new naming) has no coding quota. This
  is entitlement gating, not a separate credit pool.
- **Extra-usage fallback:** opt-in Extra Usage Pack (RMB wallet, personal
  accounts only, never expires, stacks; min top-up ¥25, ≤10/day, ≤¥3,000/
  day, balance cap ¥10,000): subscription credits deducted first, Extra
  Usage last, seamless switch when any quota is reached — but only if the
  toggle is on; optional monthly spending cap (off by default = no cap).
  Auto-reload/top-up automation: **UNKNOWN (reason)** — no auto-reload
  mechanism was on the retrieved pages. Last-call guarantee: the final
  model call completes even if it exceeds the balance.
- **Zero-extra-spend provable: YES (contract-level, conditional)** — toggle
  Extra Usage off (balance then untouched; the 80%-used "Buy" prompt is a
  purchase entry point, not an automatic charge on the retrieved pages).
  Account toggle state: **NOT RUN**. Italy/EUR billing: UNKNOWN (wallet is
  RMB-denominated on retrieved pages).

## 7. Z.ai GLM Coding Plan — Lite / Pro / Max

Primary: Z.ai, https://docs.z.ai/devpack/overview (retrieved 2026-12-14).

- **Billing domain / pool identity:** one credit pool per subscription,
  usable across supported agent tools (ZCode, Claude Code, Codex,
  OpenCode, OpenClaw etc. listed).
- **Included allowance + unit:** credits, with both a 5-hour and a weekly
  limit applying simultaneously — Lite 2,000/10,000; Pro 12,000/60,000
  (6x Lite weekly); Max 28,000/140,000 (14x Lite weekly). Per-tier USD
  prices beyond "starting at $18/month": **UNKNOWN (reason)** — not on the
  retrieved docs page.
- **Per-model multipliers (credit formula retrieved):** credits = (input x
  input-mult + cached-input x cached-mult + output x output-mult)/10,000.
  GLM-5.4: 4.6/1.1/16. GLM-5.3: 6.9/1.7/24. GLM-5.3-Flash: 1.15/0.28/4
  (halved from 2.3/0.56/8). MCP tools: calls x output multiplier (Web
  Search/Web Reader/Zread 1.2). Off-peak (outside Mon-Fri 14:00-18:00
  UTC+8) charged at 50% standard rate. Estimated weekly token allowances
  are published as ranges by cache-hit rate — estimates, not quotas.
- **Reset semantics:** 5-hour credits **rolling** ("resets 5 hours after
  consumption" — per-consumption, i.e. dynamic replenishment, not a single
  window opening); weekly **fixed**, activated at subscription, resets
  every 7 days. No daily/monthly window published.
- **Extra-usage fallback:** **Credits Pack** add-on purchasable in Console
  when 5-hour or weekly credits run out, "at a lower cost" than upgrading.
  Whether any automatic deduction/auto-purchase exists, and pack pricing/
  expiry: **UNKNOWN (reason)** — the retrieved overview does not state
  fallback order, toggle, or auto-reload.
- **Zero-extra-spend provable: UNKNOWN (reason)** — no retrieved statement
  of automatic charges (which would make it NO) nor of a disable/hard-stop
  (which would make it YES-conditional); a manual-purchase pack suggests
  manual, but suggestion is not proof.

## 8. MiniMax M Plan — Go / Explore / Build / Scale; GitHub Copilot

### 8a. MiniMax M Plan

Primary: MiniMax, https://platform.minimax.io/docs/m-plan/intro
(retrieved 2026-12-14).

- **Pool identity/entitlement:** one subscription usage pool per tier,
  multipliers vs Go: Explore 3x, Build 7.5x, Scale 11.5x. Absolute numeric
  limits per tier: **UNKNOWN (reason)** — page directs to the account
  usage page / `mmx quota` / `/v1/token_plan/remains`; no numbers printed.
  Prices: **UNKNOWN (reason)** — not on the retrieved intro page
  (consistent with MI-02 local record).
- **Windows:** 5-hour and weekly limits exist on Go/Explore/Build; on
  **Scale all models are weekly-only, no 5-hour limit**. Model split:
  on Go/Explore/Build, M4, DeepSeek V4.1 Flash, image and video models
  count **only toward the weekly limit**; other models consume both
  (premium/weekly-only sub-pool vs standard dual-meter models).
- **Reset semantics (rolling vs fixed), daily/monthly windows, carry-over:**
  **UNKNOWN (reason)** — not stated on the retrieved page.
- **Extra-usage / auto-reload / zero-spend:** **UNKNOWN (reason)** — no
  extra-usage, credit-pack, auto-reload or hard-stop mechanism was on the
  retrieved page. Pi is listed as a supported tool (product access, not a
  quota contract).

### 8b. GitHub Copilot — Pro / Pro+ / Max (individuals)

Primary: GitHub Docs,
https://docs.github.com/en/copilot/concepts/billing-and-usage/individuals/billing
(retrieved 2026-12-14).

- **Billing domain / pool identity:** one monthly AI-credit allowance
  shared across IDE, GitHub.com and Copilot CLI (flex allotment "applied
  automatically at the same rates" across surfaces); billed features:
  Chat, CLI, cloud agent, Spaces, Spark, third-party coding agents
  (completions/next-edit not billed).
- **Included allowance + unit:** 1 AI credit = $0.01 USD of model usage,
  priced per model/token. Pro $10/mo: 1,000 base + 500 flex = 1,500
  credits. Pro+ $39: 3,900 + 3,100 = 7,000. Max $100: 10,000 + 10,000 =
  20,000. Base is spent first, flex automatic second — same pool, two
  tranches, not separate model pools.
- **Windows / resets:** **monthly, fixed**: resets 00:00 UTC on the 1st of
  each calendar month regardless of signup/billing date; **no rollover**
  (unused forfeited). No 5-hour/daily/weekly subscription window on the
  retrieved page.
- **Extra-usage fallback:** additional-usage **budget in USD** (1 credit =
  $0.01 drawdown); usage beyond included credits is "billed after it
  occurs, separately from your subscription renewal", may be capped, and
  charges can land after cancellation/downgrade/budget reduction for
  already-consumed usage. Upgrade to next tier mid-cycle counts earlier
  usage inside the larger allowance. Auto-reload as such: **UNKNOWN
  (reason)** — budget mechanism retrieved, no auto-top-up rule stated.
- **Zero-extra-spend provable: UNKNOWN (reason).** A $0 additional-usage
  budget hard-stop was not stated on the retrieved page, and the
  bill-after-it-occurs + post-cancellation lag wording cuts against
  assuming one. Do not claim zero-spend for Copilot from this contract.

## 9. Conflicts and corrections vs local evidence

- **C1 (material): OpenCode Go sharing semantics.** Local
  plan-quota-matrix.md:11 says a refusing model leaves "other models keep
  their own allowance" and :16 says "Never treat a domain as one pool.
  opencode-go meters per model". The retrieved publisher page (2026-12-14)
  says the opposite: paid Go models "share one allowance", "switching
  models draws from the same allowance", and each model's monthly figure
  is only the exclusive-model equivalent. Local files are wrong/superseded
  on this point and must be corrected before any MI-12 data update;
  per-model monthly dollars must never be summed. (Local evidence still
  correctly records windows percentages 20/50/100 and the one-key boundary.)
- **C2: Command Code per-model publication.** Local
  plan-allowances.json:410 (2026-12-11) says per-model allowances "not
  published; monthlyUsd stays null". The retrieved 2026-12-14 docs publish
  boosted per-model allowances and exact credit caps (14/35 GOAT, 16/40
  Pro); the "not published" note is stale. Local GOAT windowsUsd
  $20/$50/$100 (lines 386-390) matches only the full-allowance-model USD
  equivalent, not the credit caps — storing caps as USD is the exact
  1-credit=$1 error the corrective forbids.
- **C3: Anthropic plan shape grew.** Local evidence covers Max 5x/20x with
  5h+weekly (plan-allowances.json:335-350). Retrieved 2026-12-14 pages add
  Ultra (weekly-only for verified accounts), a separate Fable weekly pool,
  opt-in usage credits with auto-reload, and distinct monthly API credits.
  Local rows are incomplete, not contradicted, on Max itself.
- **C4: Antigravity "daily" cap.** Local plan-allowances.json:380 mentions
  a tripped "daily or weekly cap". The retrieved 2026-12-14 plans page
  publishes only 5-hour refresh + weekly limits (no daily window). The
  local daily claim is **unverified against the primary page**; treat as
  UNKNOWN until a primary source states it.
- **C5: Copilot billing unit changed under the plan names.** MI-02 local
  inventory (2026-12-14 ticket, older retrieval) recorded "$15/$70/$200
  credits" for Pro/Pro+/Max. The retrieved current docs page states
  1,500/7,000/20,000 AI credits (base+flex) at 1 credit = $0.01 — i.e.
  $15/$70/$200 of base+flex value. Numbers reconcile only if base+flex is
  meant; any legacy premium-request figures were not on the retrieved
  page and are UNKNOWN here.
- **C6: Kimi weekly existence is cohort-dependent.** Any single "Kimi has/
  lacks a weekly quota" statement is wrong: legacy plans keep a 7-day
  weekly window; new plans have none (Plus and above include Kimi Code).
  Local MI-02 wording ("shared quota") stays true at monthly level but
  must not be read as a uniform weekly contract.
- **C7: Euro/Italy totals.** No retrieved page above prices Italy checkout
  in EUR incl. VAT for these plans (Kimi wallet is RMB; Anthropic/OpenAI
  pages retrieved are USD-list docs). EUR totals remain **UNKNOWN
  (reason: authenticated/client-rendered checkout, NOT RUN)** — unchanged
  from MI-02. USD list values in this artifact are vendor-published, never
  converted.

## 10. Zero-extra-spend summary (per domain)

| Domain | Provable from retrieved contract? | Mechanism / blocker |
|---|---|---|
| OpenCode Go | YES, conditional | Use balance OFF blocks at limit; $0 Budget → HTTP 429. Teams defaults ON — must be verified off per account (NOT RUN). |
| Command Code | NO | Extra credits auto-spent first over windows; no disable toggle retrieved; auto-reload exists. |
| OpenAI Codex | UNKNOWN | Automatic credit use documented; no hard-stop toggle retrieved; auto-reload optional. |
| Anthropic | YES, conditional | Disable usage-credits toggle → included usage only. |
| Google Antigravity | YES, conditional | AI Credit Overages = Never. |
| Kimi | YES, conditional | Extra Usage toggle OFF; monthly cap alone is insufficient (off by default). |
| Z.ai | UNKNOWN | Credits Pack exists; auto/manual fallback order not stated. |
| MiniMax M Plan | UNKNOWN | No extra-usage mechanism retrieved at all. |
| GitHub Copilot | UNKNOWN | USD budget exists, $0 hard-stop not stated; billed-after-occurred lag documented. |

"Conditional YES" proves only that the vendor contract contains an off
switch. No account was inspected in this ticket: every account-state cell
is **NOT RUN**, and MI-01 decision D14 (zero-extra-spend is a billing
property to prove per domain, not assumed) remains the governing rule.

## 11. Sources retrieved 2026-12-14 (publisher, URL)

- OpenCode — https://opencode.ai/docs/console/go
- OpenCode — https://opencode.ai/docs/console/billing
- OpenCode — https://opencode.ai/docs/console/budgets
- Command Code — https://commandcode.ai/docs/resources/usage-limits
- Command Code — https://commandcode.ai/docs/resources/pricing-limits
- Command Code — https://commandcode.ai/docs/provider
- OpenAI Help Center — https://help.openai.com/en/articles/20001516-managing-usage-with-gpt-6-astra-in-work-and-codex
- OpenAI Help Center — https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans
- Anthropic Support — https://support.claude.com/en/articles/11049741-what-is-the-max-plan
- Anthropic Support — https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans
- Google Antigravity — https://antigravity.google/docs/plans
- Moonshot Kimi — https://www.kimi.com/code/docs/en/kimi-code/membership
- Moonshot Kimi — https://www.kimi.com/en/help/membership/membership-extra-usage
- Z.ai — https://docs.z.ai/devpack/overview
- MiniMax — https://platform.minimax.io/docs/m-plan/intro
- GitHub Docs — https://docs.github.com/en/copilot/concepts/billing-and-usage/individuals/billing

Local evidence cited (not 2026-12-14 retrieval): plan-allowances.json
(lines 50-61, 85, 103, 127, 146, 160, 173, 187, 206-250, 290-410),
plan-quota-matrix.md:11-16, MI-01 ledger D14, MI-02 inventory,
2026-12-13-zero-extra-spend-billing.md.

## 12. NOT RUN / would settle the unknowns

- Account-level states (Use-balance off, Overages=Never, usage-credits
  disabled, Extra Usage off, balances, auto-reload rules): NOT RUN — needs
  operator-authenticated reads per held subscription (MI-03/MI-11 boundary).
- OpenCode Go current per-model exclusive-equivalent table (Console Go
  page) and Go Plus/Teams multipliers per model: retrieve
  https://opencode.ai/console/go authenticated or the models API fields.
- Anthropic Ultra multiplier/windows and Pro window set: retrieve the
  linked Ultra article (17728952) and Pro article (8325606).
- Antigravity 5-hour window anchor and weekly reset anchor/model groups:
  retrieve the Antigravity CLI usage/settings pages directly (not snippets).
- Kimi per-tier monthly credit totals and Italy billing currency/route.
- Z.ai per-tier USD prices, Credits-Pack price/expiry and fallback order;
  MiniMax numeric limits, reset semantics and any extra-usage path.
- Copilot $0-budget hard-stop semantics and auto-reload existence.
- Live exhaustion behaviour for every domain: NOT RUN (no probes sent;
  #192 environment legs still govern).
=== END ARTIFACT ===

COMPACT SUMMARY:
{
  "ticket": "MI-04 #276 (map #272)",
  "sources": [
    "https://opencode.ai/docs/console/go",
    "https://opencode.ai/docs/console/billing",
    "https://opencode.ai/docs/console/budgets",
    "https://commandcode.ai/docs/resources/usage-limits",
    "https://commandcode.ai/docs/resources/pricing-limits",
    "https://commandcode.ai/docs/provider",
    "https://help.openai.com/en/articles/20001516-managing-usage-with-gpt-6-astra-in-work-and-codex",
    "https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans",
    "https://support.claude.com/en/articles/11049741-what-is-the-max-plan",
    "https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans",
    "https://antigravity.google/docs/plans",
    "https://www.kimi.com/code/docs/en/kimi-code/membership",
    "https://www.kimi.com/en/help/membership/membership-extra-usage",
    "https://docs.z.ai/devpack/overview",
    "https://platform.minimax.io/docs/m-plan/intro",
    "https://docs.github.com/en/copilot/concepts/billing-and-usage/individuals/billing"
  ],
  "unknown_fields": [
    "OpenCode Go current per-model monthly equivalents (Console table not retrieved; local 2026-11-22 figures stale and non-additive)",
    "Command Code full per-model allowance table beyond retrieved deal cards",
    "OpenAI included token/message quota numbers (opaque by design; only estimated ranges published)",
    "OpenAI hard-stop toggle for credit use (none retrieved)",
    "Anthropic Ultra multiplier and exact Pro window set (linked articles not retrieved)",
    "Antigravity 5h window anchor, weekly reset anchor, model-group sub-pools",
    "Kimi per-tier monthly credit totals, monthly reset anchor day, Italy/EUR billing",
    "Z.ai per-tier USD prices, Credits Pack price/expiry/fallback order",
    "MiniMax numeric limits, reset semantics, extra-usage/auto-reload path",
    "Copilot $0-budget hard-stop semantics and auto-reload existence",
    "EUR Italy checkout totals incl. VAT for all plans",
    "All account-level toggle/balance/auto-reload states (NOT RUN)"
  ],
  "conflicts": [
    "C1 OpenCode Go: local plan-quota-matrix.md:11,16 claims per-model separate allowances; retrieved publisher page says ONE shared allowance, per-model figures are exclusive-model equivalents, never additive",
    "C2 Command Code: local plan-allowances.json:410 says per-model allowances not published; retrieved docs publish boosted per-model allowances and credit caps (GOAT 14/5h, 35/7d); storing caps as USD repeats the 1-credit=$1 error",
    "C3 Anthropic local Max-only rows incomplete vs retrieved Ultra weekly-only, Fable premium pool, usage credits with auto-reload",
    "C4 Antigravity local daily-cap claim (plan-allowances.json:380) not corroborated by retrieved plans page (5h+weekly only)",
    "C5 Copilot MI-02 credit dollar figures reconcile only as base+flex AI Credits (1500/7000/20000 at $0.01); legacy premium-request terms not retrieved",
    "C6 Kimi weekly quota is cohort-dependent: legacy plans keep 7-day weekly, new plans have none",
    "C7 No EUR Italy checkout totals retrieved for any plan; USD list only, never converted"
  ],
  "blocked": false,
  "summary": "Quota contracts retrieved 2026-12-14 from 16 primary publisher pages for 9 domains. Key results: OpenCode Go is one shared dollar allowance (5h rolling 20%, weekly fixed Mon 00:00 UTC 50%, monthly billing-cycle 100%) with opt-in Use-balance fallback (Teams defaults ON) and a $0 Budget hard stop, so zero-extra-spend is provable only conditionally. Command Code credits are usage-value units, not $1 each (GOAT 14cr/5h, 35cr/7d; rolling windows; extra credits auto-spent first), so zero-extra-spend is NOT provable from terms. OpenAI Codex is opaque/shared with automatic credit draw (hard stop UNKNOWN); Anthropic Max/Ultra have 5h+weekly (Ultra weekly-only, separate Fable pool) with a disable-able usage-credit switch (conditional YES); Antigravity is opaque work-based 5h+weekly with Overages=Never (conditional YES); Kimi new plans dropped weekly (legacy keeps it), shared monthly pool, RMB Extra Usage toggle (conditional YES); Z.ai publishes exact credit caps and per-model multipliers but fallback order UNKNOWN; MiniMax publishes only tier multipliers 1x/3x/7.5x/11.5x with weekly-only Scale and weekly-only flagship models, limits UNKNOWN; Copilot is monthly fixed-reset AI Credits (base+flex, no rollover) with bill-after-occurred additional usage (zero-spend UNKNOWN). Local plan-allowances/matrix evidence is superseded on OpenCode sharing (C1) and Command Code publication (C2). No account state verified: all account-level cells NOT RUN; no inference, purchase, or setting change made."
}
