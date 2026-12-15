# CSI coverage denominator + connected-plan ladders — 2026-12-15

Wayfinder #328, tickets #334/#335 (Track E slice). Access date for web
sources: 2026-12-15. Primary sources only for prices/limits; HTTP
reachability is not evidence; USD figures are never converted to EUR;
Italy EUR is stated only where an official Italy page publishes it.

## Coverage denominator (local files)

Sources: `references/gateway-sync/2026-12-11/catalog.json` (204 routes) and
`references/plan-allowances.json` (5 domains).

- Exposed routes: 204 (204 unique ids). Unique canonical models: **140**
  (id with first `/`-segment stripped, lowercased; stripping `:free`-style
  suffixes instead gives 137 — 140 is the headline denominator).
- `providerType` families: `gateway` 166 routes, `opencode-go` 38 routes;
  all 38 opencode-go canonicals also appear under gateway routes.
- Plan-allowance domains: `opencode-go` (dollar-metered, plans go/go-plus/
  go-teams), `openai-codex` (opaque, plus/pro), `anthropic` (opaque,
  max-5x/max-20x — NOT connected; no Anthropic OAuth in discovery),
  `google-antigravity` (opaque, free/ai-pro/ai-ultra), `command-code`
  (dollar-metered, plans goat/go, localAccountCount=0).
- Date mismatch: the 2026-12-11 catalog has 38 `go/*` routes (matches
  discovery) but 0 `goat/*` routes and no per-group attribution for
  bare/vendor routes; gateway routes cannot be split into
  Codex/Antigravity/goat from the catalog alone.
- All 204 catalog rows: entitlement UNKNOWN, quota UNKNOWN, inference NOT RUN.

Evidence gaps across 140 canonical models × 3 dimensions (benchmarks,
lifecycle, current published limits) = 420 cells: **409 with no verified
current evidence, 11 verified** (benchmarks 0/140; lifecycle 3/140 verified
in-denominator; per-model published limits 8/140 — family-level window
structure is verified, per-model token/request limits are unpublished/opaque).
Route level: 612 entitlement/quota/inference cells, 0 verified.

## Connected families — official ladders

### OpenAI / Codex (connected: ChatGPT Plus ×2)
Plus USD 20/month billed monthly; Italy EUR checkout UNKNOWN. Codex share
one agentic allowance with 5h limit + weekly limit (5h reset does not
replenish weekly), opaque, no published token quota. Third-party OAuth-token
use in external clients is not documented as supported. Alternatives: Pro
USD 100/200/500 tiers (weekly-only allowance), EUR UNKNOWN.
Sources: help.openai.com/articles/6950777, /20001498, /11369540, /9793128,
it-it/articles/10421635.

### Google Antigravity (connected: ×9 accounts, 1 disabled, tier UNKNOWN)
AI Pro EUR 21.99/month on the official Italy page (candidate tier, NOT
verified as held); Antigravity quota refreshes 5-hourly with a separate
weekly limit, work-based, no fixed counts; optional AI-credit overages.
Direct OAuth-token use in third-party software is not documented. Free and
Google AI Plus (EUR 4.99 IT) are weekly-refresh only; Ultra from EUR 99.99
(5×) / 219.99 (20×) IT. Antigravity has no separate price — entitlement
follows the Google AI plan.
Sources: gemini.google/it/subscriptions, one.google.com/about/google-ai-plans,
antigravity.google/docs/plans, antigravity.google/terms.

### OpenCode Go (connected: Go group key, prefix `go`, 38 models)
USD 10/month plus tax, billed monthly; Italy EUR UNKNOWN. One shared
allowance per API key: 5h rolling 20%, weekly (Mon 00:00 UTC) 50%, monthly
100%; per-model dollar figures are exclusive-model equivalents, never
additive. Pi is an officially listed supported harness.
Alternatives: Go Plus USD 40/month, Go Teams USD 20/member/month; EUR UNKNOWN.
Sources: opencode.ai/docs/console/go, opencode.ai/docs/console/harnesses/pi.

### goat (connected: 1 key entry, 115 models, enabled)
Identity UNKNOWN. Local hypothesis only: `scripts/quota.mjs` maps gateway
prefix `goat/` → domain `command-code`, and MI-02 documents a Command Code
plan named GOAT (USD 10/month). The 2026-12-11 catalog shows 0 `goat/*`
routes and plan-allowances `command-code.localAccountCount=0`, so no
Command Code ladder is asserted for the connected goat group.
Resolving evidence (sanitized, host only): the upstream base-url host
configured for the `goat` group, vendor invoice/account evidence, or CPA
management metadata naming the upstream provider.
Sources (candidate attribution only): commandcode.ai/pricing,
commandcode.ai/docs/provider, commandcode.ai/docs/resources/usage-limits.

## Interpretation for #336–#338

Only family-level window structures are verified (Codex 5h+weekly opaque,
Antigravity 5h+weekly work-based, OpenCode Go 20/50/100 fractions). Per-model
capacity beyond OpenCode Go's dollar-metered allowances has no verified
published limits in the denominator files, so #336 estimates must stay
NOT_ESTIMABLE for opaque families unless attributable telemetry supports an
empirical estimate, and #337/#338 proposals must not present per-model token
capacities for Codex/Antigravity as verified.
