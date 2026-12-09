# Country-aware subscription catalog (Italy, EUR)

Wayfinder ticket #100 of map #96, `darkrei08/pi-model-fit`.

Question: what is the subscription catalog for this operator, country-aware, and which
plan facts are verifiable today? Directive reference WF-023.

Inputs read first: `references/research/2026-12-08-pricing-source-precedence.md`
(precedence tiers, 18 fields no source publishes) and `references/plan-allowances.json`
(local memory, refresh 2026-11-22). This note supersedes neither: the JSON keeps the
per-model dollar allowances, this note keeps the plan-level, country-aware view.

Country: **Italy**. Requested currency: **EUR**. Nothing below is inferred from old
messages, and no plan was purchased.

## Sources read today (2026-12-09)

| ID | Source | URL | States |
| --- | --- | --- | --- |
| CH-GPT | ChatGPT Italy pricing page | https://chatgpt.com/it-IT/pricing/ | plan feature matrix (Free, Go, Plus, Pro); prices render client-side and were not in the retrieved text |
| OAI-PLUS | OpenAI Help, what ChatGPT Plus is | https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus | Plus base price $20/month |
| OAI-MC | OpenAI Help, multi-currency billing | https://help.openai.com/en/articles/10421635-multicurrency-billing | billing currency per country; Italy is billed in EUR; VAT shown at checkout |
| CL-IT | Claude Italy pricing page | https://claude.com/it/pricing | Pro $20/month ($17 with annual), Max $100, Ultra $200, Team, Enterprise; "prices do not include applicable taxes"; 5-hour and weekly limits; up to 1M context varies by model |
| AG-PL | Antigravity plans | https://antigravity.google/docs/plans/ | baseline quota per plan, 5-hour refresh, weekly limit, AI credits for overages |
| OC-GO | OpenCode Go | https://opencode.ai/docs/console/go/ | Go $10, Go Plus $40, Go Teams $20/member (2-minimum); 5h = 20 %, week = 50 %, month = 100 % of the allowance |
| ECB | ECB euro reference rates, daily XML | https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml | 2026-12-08: 1 EUR = 1.0846 USD |

Not read today: Google One / AI Pro / AI Ultra prices (the Antigravity page publishes no
price), OpenCode tax treatment, CLIProxyAPI billing pages (needs a client key), the
authenticated gateway catalog.

## Providers actually configured on this machine

`node scripts/plan.mjs` on 2026-12-09 reports `{"openai":"plus","anthropic":"unknown"}`;
`references/plan-allowances.json` additionally records one OpenCode Go API key and eight
Antigravity accounts behind `cliproxyapi`. A configured provider is not a proof of
entitlement, and the plan identity below is only what the local detector can read.

## The catalog

Prices are as published in USD unless a row says otherwise. "Not published" is a fact
about the source, not an estimate.

### 1. `opencode-go` (native provider and gateway prefix `go`)

| Field | Value |
| --- | --- |
| Plan identifier | not readable from the API key; published plans are `Go`, `Go Plus`, `Go Teams` |
| Country | available internationally; workspace regions default to Europe & United States |
| Currency | USD |
| Monthly price | `Go` $10, `Go Plus` $40, `Go Teams` $20/member/month (2-member minimum) |
| Annual price | not published |
| Tax / VAT | not published on the page read |
| Purchase channel | OpenCode Console (card or workspace credit) |
| Included model families | the current Go catalog (DeepSeek, GPT Luna, Claude Haiku, Kimi, MiniMax, Qwen, Gemini Argon, GLM, LongCat, free routes) |
| Effort levels | per model, from the Go models endpoint; no plan-level effort |
| Model-specific restrictions | free/contributor routes are region-limited and some train on data; DeepSeek and LongCat need the Global region setting |
| Published allowance | per-model monthly USD, not tokens; Console estimates requests per 5 hours |
| Quota windows | 5-hour rolling = 20 % of the monthly allowance, weekly = 50 %, monthly = the paid period |
| Reset semantics | 5-hour window starts at first use; weekly resets Monday 00:00 UTC; monthly resets when a new paid period starts |
| Shared quota | all paid models share one allowance (Go Teams: per member) |
| Fallback | free models, or `Extra Usage` from Console credits when enabled |

### 2. `openai-codex` (native `openai-codex/*`, gateway `cliproxyapi/gpt-*`)

| Field | Value |
| --- | --- |
| Plan identifier | `plus` (detected locally from the account) |
| Country | Italy |
| Currency | EUR billed (multi-currency billing); list price quoted in USD |
| Monthly price | $20 base for Plus; the EUR total including VAT is shown only at checkout |
| Annual price | not published |
| Tax / VAT | Italian VAT applied at checkout, shown there only |
| Purchase channel | ChatGPT web (chatgpt.com), Profile > Upgrade |
| Included model families | GPT-6.2 Sol, GPT-6.1 Sol, GPT-6 Astra, GPT-6 Sol, GPT-6 Luna, GPT-5.6 family, GPT-5 Thinking Mini (Plus column of the matrix) |
| Effort levels | not published as a plan fact; per-route levels come from the Pi listing |
| Model-specific restrictions | Plus gets limited or extended access per model (matrix); Pro gets "no limits" on some |
| Published allowance | none: no token or request quota is published |
| Quota windows | 5-hour and weekly (Codex documentation) |
| Reset semantics | 5-hour and weekly windows; banked and paid resets exist per OpenAI Help |
| Shared quota | one allowance shared by Codex, ChatGPT Work and other agentic features |
| Fallback | none published; Plus is the fallback of the API route, not the reverse |

### 3. `anthropic` (native `anthropic/*`, gateway `cliproxyapi/claude-*`)

| Field | Value |
| --- | --- |
| Plan identifier | `unknown`: local detection cannot read it and the OAuth login is expired |
| Country | Italy |
| Currency | prices listed in USD; taxes added locally |
| Monthly price | Pro $20, Max $100, Ultra $200 (Team $25/seat monthly, $20 annual; Enterprise $20/seat + usage) |
| Annual price | Pro $17/month with $200 billed up front; Team standard seat $20/month annually |
| Tax / VAT | "I prezzi indicati non includono le imposte applicabili": Italian VAT is added at checkout |
| Purchase channel | claude.com / Claude app |
| Included model families | Fable, Opus, Sonnet, Haiku; Pro and above include Claude Code |
| Effort levels | not published as a plan fact |
| Model-specific restrictions | Fable is credit-paid on Pro and included up to half the weekly limit on Max; Opus is not on the Free plan |
| Published allowance | none: no token or request quota |
| Quota windows | 5-hour session plus a weekly limit across all models; Ultra has no 5-hour limit for verified accounts and 10x the Pro weekly usage |
| Reset semantics | rolling 5-hour session and weekly window; not published in detail |
| Shared quota | one allowance across chat and Claude Code |
| Fallback | usage credits continue past the plan at API rates |

### 4. `google-antigravity` (gateway `cliproxyapi/gemini-*`, 8 accounts)

| Field | Value |
| --- | --- |
| Plan identifier | per account, not readable locally; the published tiers are Free / Google AI Plus / Google AI Pro / Google AI Ultra |
| Country | Italy |
| Currency | not published on the Antigravity page |
| Monthly price | not read today: Google One plan prices live on Google One, the Antigravity page publishes no price |
| Annual price | not read today |
| Tax / VAT | not published on the page read |
| Purchase channel | Google One subscription; Google Workspace plans do not include Antigravity higher limits |
| Included model families | Gemini models (Gemini 4 Hydrogen on every plan; Neon, Carbon on Pro and above), plus partner models on paid tiers |
| Effort levels | not published as a plan fact |
| Model-specific restrictions | model availability differs by plan; Work-based limits correlate with work done, not tokens |
| Published allowance | none: no token or request number |
| Quota windows | Free and AI Plus: weekly. AI Pro: 5-hour refresh until the weekly limit. AI Ultra: 5-hour refresh plus the highest weekly limit |
| Reset semantics | 5-hour refresh and weekly reset |
| Shared quota | yes: the Gemini quota is shared across models, and a tripped cap blocks the whole account |
| Fallback | purchased AI credits, consumed at Gemini Enterprise pricing, controlled by the AI Credit Overages setting (`Never` / `Always`) |

## EUR / USD

The ECB reference rate on 2026-12-08 is **1 EUR = 1.0846 USD**. It is a reference for
comparison only: a vendor price in EUR is set by the vendor, not computed from this
rate, and no row above converts a USD list price into an expected EUR charge. VAT
(Italy, 22 %) is on top wherever the vendor adds it at checkout.

## Fields no source publishes today

- A token or request quota for the three opaque plans (Codex Plus, Claude Pro/Max/Ultra, Antigravity).
- The exact EUR price of each plan before checkout.
- Annual prices for Codex and Antigravity.
- Tax treatment for OpenCode Go and Antigravity.
- Effort levels as a plan fact for every provider (the gateway catalog is the only per-route source).
- Account-specific remaining capacity: the usage endpoints and the vendor usage screens are the only places.

## Distinctions kept

- **Commercial plan terms** (this note) vs **account-specific observed capacity**
  (`references/plan-allowances.json`, the gateway usage keeper). Never merge the two.
- **Plan identity** detected locally vs **plan entitlement** proven by a vendor page. The
  `anthropic: unknown` detection means no plan may be assigned from it.

## Uncertainties

- The OpenAI and Antigravity price cells are missing because the pages render prices
  client-side or do not publish them; a browser read of the logged-in checkout would be
  needed, and that is the operator's account action, not this research.
- OpenCode Go plan identity behind the local API key is unproven.
- Antigravity plan per account is unproven for all eight accounts.

## Downstream

- `references/plan-allowances.json` stays the machine-readable allowance memory; a
  country/price block can be added from this note when the operator wants it.
- #101 (shared-budget reservation) consumes the window semantics here.
- Any purchase or configuration change stays a manual operator action.
