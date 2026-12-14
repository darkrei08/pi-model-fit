# MI-02 — Italy subscription market inventory

Date/access: 2026-12-14. Map #272, ticket #274. Method: official vendor pages
retrieved via PiWorkflow wave-1 agent (workflow run 8e680892-d17e-4f6f-8e7c-2421d875d196;
Pi Data Search discovery blocked_by_policy, direct primary-URL fetch fallback).
No purchase, no checkout, no inference. Italy EUR checkout prices are UNKNOWN
where the official page did not render amounts; USD list prices below are
vendor-published list, never converted to EUR by this ticket.

## Corrigendum MI-R02 (2026-12-14, consolidation)

MI-15 defect: this artifact cited domain names/path fragments only (0 https
URLs). Repair method: `research_status` reported discovery
`blocked_by_policy` (hosted-keyless not allowed; not bypassed); direct HTTP
fetch (the repo toolchain's first fallback) was re-run per recovered URL on
2026-12-14. A fragment was promoted to a full URL only where the exact
host+path fragment already existed in this artifact (bullet or source
list); every URL below returned HTTP 200 on that re-fetch. HTTP 200 proves
the URL exists today; it does not by itself re-prove each figure, so the
original wave-1 figures keep their original confidence and the UNKNOWN
labels below are unchanged.

Recovered URLs (fragment in artifact -> full URL, HTTP 200 2026-12-14):
`one.google.com/about/google-ai-plans`, `antigravity.google/docs/plans`,
`claude.com/it/pricing`, `claude.com/pricing`, `chatgpt.com/pricing`,
`chatgpt.com/it-IT/pricing`, `opencode.ai/go`,
`opencode.ai/docs/console/go`, `commandcode.ai/pricing`,
`commandcode.ai/docs/provider`, `commandcode.ai/docs/resources/usage-limits`,
`docs.z.ai/devpack/overview`, `z.ai/subscribe`, `kimi.ai/membership/pricing`,
`kimi.com/code/docs/en/kimi-code/membership`,
`platform.minimax.io/docs/m-plan/intro`, `minimax.io/m-plan`,
`api-docs.deepseek.com/quick_start/pricing`,
`github.com/features/copilot/plans`, `cursor.com/pricing`,
`ai.google.dev/gemini-api/docs/pricing` — each prefixed with `https://`.
Source-index ids `mi02-*` (2026-12-14) mirror this list.

Explicit downgrades (unchanged figures, weaker standing):
- OpenAI Help claims cited by article number only (6950777, 9793128,
  10421635): UNVERIFIED in this artifact. Full Help URLs exist in mi03's
  summary; that is a cross-reference, not mi02 evidence.
- OpenCode, Command Code, Kimi, MiniMax, DeepSeek and Copilot bullets had
  no host/path in the bullet itself (URLs only in the source list):
  claim-to-URL linkage is INFERRED from the source list, not recorded
  per claim.
- Cursor/X Subscription details beyond `cursor.com/pricing`: UNVERIFIED
  (`docs.grok.com` was host-only/garbled in-artifact).
- Qwen: remains UNKNOWN (no official page retrieved), as originally stated.
- Italy EUR checkout totals and VAT-inclusive totals: remain UNKNOWN
  exactly where the bullets say so; no USD figure was converted.

## Verified prices

Italy EUR (official IT pages, retrieved):
- Google AI Plus 4.99 EUR/mo; Google AI Pro 21.99 EUR/mo; Google AI Ultra
  from 99.99 EUR/mo (one.google.com/about/google-ai-plans). Antigravity has no
  separate price; entitlement tied to AI plans (antigravity.google/docs/plans).

USD list (official pages/help retrieved; EUR/VAT checkout UNKNOWN for Italy):
- OpenAI: Plus $20/mo; Pro tiers $100/$200/$500 (incl. higher API-credit
  allowances per tier, help.openai.com 6950777 + 9793128); EEA multicurrency
  billing + SCA (10421635). EUR Italy checkout totals UNKNOWN (IT pricing page
  renders no amounts — recorded conflict, not estimated).
- Anthropic: Pro $20 ($17 annual-equivalent shown), Max $100, Ultra $200
  (Max/Ultra include API credits $100/$200 per claude.com/it/pricing),
  Team $20–25/seat ($100–125 Premium), Enterprise $20/seat + usage. IT page
  quotes USD, tax excluded: EUR checkout UNKNOWN.
- OpenCode: Go $10/mo, Go Plus $40/mo, Teams $20/member/mo; 3/6/12-month terms
  retrieved; consumer VAT-inclusive figures $12.20/$48.80 (22%) retrieved.
  Extra Usage / use balance exists. Pi explicitly validated by vendor.
- Command Code: Go $1, GOAT $10, Pro $20, Max 10x $100, Max 20x $200,
  Team $40, MOAT $10/mo or $60/yr (+processing fee). Rolling 5h/weekly credit
  caps per plan retrieved (usage-limits doc). Provider API (OpenAI/Anthropic
  compatible) from GOAT; Go plan API is extra-usage only. Pricing page contains
  "placeholder" markers on Go/Teams cards: flagged, values treated as published.
- Z.ai GLM Coding Plan: entry "from $18/month" (docs.z.ai/devpack/overview);
  5h/weekly credits Lite 2000/10000, Pro 12000/60000, Max 28000/140000; per-tier
  USD prices UNKNOWN (subscribe page body did not render prices).
- Kimi/Moonshot: Plus $19 (annual $180), Pro $39 ($372), Max $99 ($948),
  Ultra $199 ($1908) list; promo monthly shown alongside ($15/$31/$79/$159),
  flagged. Kimi Code included in Plus+ with shared quota; Extra Usage RMB wallet.
- MiniMax M Plan: tiers Go/Explore/Build/Scale with multipliers 1x/3x/7.5x/11.5x
  retrieved; prices UNKNOWN (m-plan page rendered shell only). Pi support
  documented. API PAYG retrieved: M4 $0.80/$3.10, M3.1 Flash $0.15/$0.60 per 1M.
- DeepSeek: no consumer subscription found; API PAYG USD only (flash
  $0.15/$0.60, pro $0.66/$1.98 per 1M, off-peak cache-miss variant retrieved).
- GitHub Copilot: Free $0, Pro $10 ($15 credits), Pro+ $39 ($70), Max $100 ($200).
- Cursor: pricing URL now redirects to grok.com; current plans are X
  Subscription (Free $0, Plus $8, Premium $30, Super $100, Ultra $200; annual
  $80/$300/$1000/$2000 excl. tax, docs.grok.com). Legacy Pro $20/Pro+ $60/
  Ultra $200/Teams $40–120 for existing customers only. Naming conflict recorded.
- Qwen: UNKNOWN — no official subscription/pricing page retrieved 2026-12-14;
  searches returned third-party aggregators only, not used as evidence.

## Entitlement vs Pi access (separation enforced)

Official-client entitlement was recorded separately from Pi/CLIProxyAPI access
for every plan. Only OpenCode Go and MiniMax explicitly document Pi; Command
Code documents a compatible Provider API from GOAT upward; Kimi counts
third-party tools in shared quota. For all other plans, Pi/API compatibility is
UNKNOWN from the retrieved pages and was not assumed. No unsupported auth
method or quota circumvention is recommended anywhere in this inventory.

## Source URLs retrieved 2026-12-14

chatgpt.com/pricing, chatgpt.com/it-IT/pricing, help.openai.com articles
6950777/9793128/10421635, claude.com/pricing, claude.com/it/pricing,
one.google.com/about/google-ai-plans, antigravity.google/docs/plans,
ai.google.dev/gemini-api/docs/pricing, opencode.ai/go,
opencode.ai/docs/console/go, commandcode.ai/pricing,
commandcode.ai/docs/provider, commandcode.ai/docs/resources/usage-limits,
z.ai/subscribe, docs.z.ai/devpack/overview, kimi.ai/membership/pricing,
kimi.com/code/docs/en/kimi-code/membership,
platform.minimax.io/docs/m-plan/intro, platform.minimax.io/docs/pricing/overview,
minimax.io/m-plan, api-docs.deepseek.com/quick_start/pricing,
github.com/features/copilot/plans, cursor.com/pricing (→ grok.com/pricing),
docs.grok.com/build/agents-window help pricing.

## Unknowns / NOT RUN

- EUR Italy checkout totals incl. VAT: UNKNOWN for OpenAI, Anthropic, OpenCode,
  Command Code, Z.ai, Kimi, MiniMax, Copilot, Cursor (authenticated or
  client-rendered checkout). Required operator evidence: screenshots/exports
  of the Italian checkout for each plan the operator actually holds.
- Operator's actual paid prices per held subscription: NOT VERIFIED (MI-03).
- Pi-listed/installed/entitled/inference/quota stages for every plan: NOT RUN
  in this ticket (owners MI-06/MI-07/MI-04).

Conflicts recorded: OpenAI IT page (no amounts) vs Help USD list; Cursor→X
Subscription migration; Command Code placeholder markers; Kimi promo vs list.
