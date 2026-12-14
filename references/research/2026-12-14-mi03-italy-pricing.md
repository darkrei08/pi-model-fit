# MI-03 — Local pricing, taxes and actual recurring cost (Italy)

Date/access: 2026-12-14. Map #272, ticket #275 (#272 campaign, MI-03).
Method: read-only primary-source retrieval (Firecrawl scrape of official
publisher pages, 2026-12-14) plus local repo evidence. No purchase, no
checkout, no paid inference/probe, no credential-content read, no threshold
edit. USD list prices are never converted to EUR in this ticket; a converted
or VAT-multiplied figure is recorded only where the vendor itself published
that exact incl-VAT or term total. Figures labelled "local evidence" are
repo files with path:line, NOT 2026-12-14 retrievals.

## 1. Retrieved Italy EUR (vendor-published, Italia page)

| Plan | Native currency | Official list (retrieved 2026-12-14) | Italy web checkout incl VAT | Annual / multi-month total | Effective monthly | Promo vs renewal | VAT treatment as retrieved |
|---|---|---|---|---|---|---|---|
| Google AI Plus | EUR | 4,99 €/mese | UNKNOWN (reason: Italia marketing page shows monthly headline; VAT incl/excl not stated in retrieved headings) | UNKNOWN (reason: annual term not rendered on retrieved page) | 4,99 €/mese (vendor monthly headline) | UNKNOWN (reason: student/1-year offers in footnotes, renewal price not rendered) | UNKNOWN (reason: not stated in retrieved text) |
| Google AI Pro | EUR | 21,99 €/mese | UNKNOWN (same reason) | UNKNOWN (same reason) | 21,99 €/mese | UNKNOWN (same reason) | UNKNOWN (same reason) |
| Google AI Ultra | EUR | A partire da 99,99 €/mese | UNKNOWN (same reason; "from" tier) | UNKNOWN (same reason) | from 99,99 €/mese | UNKNOWN (same reason) | UNKNOWN (same reason) |

Source: Google, https://one.google.com/about/google-ai-plans (Italia region
selector, hl=it-IT), retrieved 2026-12-14. Reconciles MI-02 exactly:
4.99 / 21.99 / from 99.99 EUR/mo
(references/research/2026-12-14-mi02-italy-subscription-inventory.md,
local evidence). Antigravity has no separate price (MI-02, local evidence);
2026-12-14 retrieval confirms Antigravity limits are a listed Pro/Ultra
benefit on the same page, not a separate SKU price.

## 2. USD list with VAT / term figures actually retrieved

| Provider / plan | Native currency | Official list | Incl-VAT figure actually retrieved | Term totals actually retrieved (pre-tax unless vendor says incl) | Effective monthly (vendor-stated or published-total arithmetic, labelled) | Promo vs renewal |
|---|---|---|---|---|---|---|
| OpenCode Go | USD | $10/mo | $12.20/mo incl. 22% VAT (consumer); "$10 + VAT for businesses" | 3mo $28.50 ($9.50/mo); 6mo $55.50 ($9.25/mo); 12mo $108 ($9/mo) — docs table, tax not included in table; gift terms say "plus applicable tax" | $9/mo on 12-month term (vendor-stated in docs table); incl-VAT annual total UNKNOWN (reason: term table rendered pre-tax, no incl-VAT term total retrieved) | UNKNOWN (reason: no promo/renewal split retrieved; cancel stops next renewal, access to paid-term end, is retrieved) |
| OpenCode Go Plus | USD | $40/mo | $48.80/mo incl. 22% VAT (consumer); "$40 + VAT for businesses" | 3mo $114 ($38/mo); 6mo $222 ($37/mo); 12mo $432 ($36/mo) — same tax caveat | $36/mo on 12-month term (vendor-stated); incl-VAT annual UNKNOWN (same reason) | UNKNOWN (same reason) |
| OpenCode Go Teams | USD | $20/member/mo | UNKNOWN (reason: no incl-VAT Teams figure rendered) | Monthly only (retrieved: "Go Teams is monthly only") | $20/member/mo (vendor list) | UNKNOWN |
| Command Code MOAT | USD | $10/mo or $60/yr | UNKNOWN (reason: "+ processing fee" shown on subscription cards; fee amount and VAT not rendered) | $60/yr retrieved | $5/mo derived arithmetic only ($60/12 published total) — NOT a vendor-stated effective monthly | UNKNOWN |

Sources, retrieved 2026-12-14, publisher OpenCode (Anomaly):
- https://opencode.ai/go (redirects to /console/go): "$12.20 per month incl.
  22% VAT / $10 + VAT for businesses" (Go); "$48.80 ... / $40 + VAT"
  (Go Plus); "Works in OpenCode, Claude Code, Codex and Pi"; Extra Usage
  top-up exists.
- https://opencode.ai/docs/console/go/ : plan table Go $10 / Go Plus $40 /
  Go Teams $20/member; billing-cycles table 3/6/12-month totals above;
  "cost 5%, 7.5%, and 10% less than paying monthly"; gift prices "plus
  applicable tax"; validated clients incl. Pi.
Reconciliation with MI-02 (local evidence): MI-02 recorded consumer
VAT-inclusive $12.20/$48.80 (22%) and 3/6/12-month terms. 2026-12-14
retrieval CONFIRMS both, and resolves the apparent conflict: $10/$40 is the
pre-tax/business base, $12.20/$48.80 is the consumer incl-22%-VAT headline.
Currency symbol remains "$" (USD) on the retrieved page even for the
VAT-inclusive figure; no EUR amount was retrieved, so Italy EUR checkout =
UNKNOWN (reason: vendor renders USD + 22% VAT, no EUR total). Do not
relabel $12.20 as EUR.

Command Code source: Command Code, https://commandcode.ai/pricing ,
retrieved 2026-12-14: Go $1/mo + processing fee, GOAT $10/mo + processing
fee, Max $100/mo + processing fee, Teams $40/mo + processing fee, MOAT
"$10/month or $60/year"; comparison table Pro $20/mo, Max 10x $100/mo,
Max 20x $200/mo. "placeholder" markers still present on Go/Teams cards
(CONFLICT, carried from MI-02). Italy EUR/VAT checkout UNKNOWN (reason:
USD cards + unnamed processing fee; no EUR/VAT total rendered).

## 3. USD list only — Italy EUR checkout UNKNOWN (authenticated/client-rendered)

| Provider / plan | USD list retrieved 2026-12-14 | Annual/multi-month | Italy EUR incl VAT | Source (publisher, accessed 2026-12-14) |
|---|---|---|---|---|
| OpenAI ChatGPT Plus | $20/mo billed monthly; no annual billing ("we do not support annual billing or the option to pay for multiple months in advance") | None published/retrieved | UNKNOWN (reason: chatgpt.com/it-IT/pricing retrieved 2026-12-14 renders plan names and "/mese" with NO amounts; EUR is a supported EEA billing currency and localized prices "may differ from a conversion of the U.S. price"; tax shown at checkout/invoice only; SCA may apply in EEA) | OpenAI Help 6950777; OpenAI Help 10421635 (multicurrency billing); https://chatgpt.com/it-IT/pricing/ |
| OpenAI ChatGPT Pro 100 / 200 / 500 | $100 / $200 / $500 per month (USD table) | Monthly only ("Pro is billed monthly. Annual billing ... not available") | UNKNOWN (same reason as Plus) | OpenAI Help 9793128 (About ChatGPT Pro tiers) |
| Anthropic Claude Pro | $20/mo monthly; $17/mo with annual ($200 billed up front) | $200/yr up front (vendor-stated) | UNKNOWN (reason: claude.com/it/pricing retrieved 2026-12-14 quotes USD and states "I prezzi indicati non includono le imposte applicabili" — prices exclude applicable taxes; no EUR total rendered) | Anthropic, https://claude.com/it/pricing |
| Anthropic Claude Max | $100/mo | Monthly cycle only (retrieved billing-cycle row) | UNKNOWN (same reason) | same |
| Anthropic Claude Ultra | $200/mo | Monthly cycle only | UNKNOWN (same reason) | same |
| Anthropic Team Standard / Premium | $20/$100 per seat/mo annual; $25/$125 monthly | Annual-equivalent as above | UNKNOWN (same reason) | same |
| Anthropic Enterprise | US$20/seat/mo + taxes, billed annually, min 20 seats | Annual | UNKNOWN (same reason) | same |
| GitHub Copilot Free / Pro / Pro+ / Max | $0 / $10 / $39 / $100 USD per user/mo; credits $15/$70/$200 | UNKNOWN (reason: no annual price retrieved on plans page) | UNKNOWN (reason: USD only retrieved; no Italy EUR/VAT total rendered) | GitHub, https://github.com/features/copilot/plans |
| Z.ai GLM Coding Plan | "Starting at just 18 USD per month" (entry tier only); per-tier USD UNKNOWN | UNKNOWN (reason: subscribe page body did not render prices; docs publish credits Lite 2000/10000, Pro 12000/60000, Max 28000/140000 per 5h/week, not prices) | UNKNOWN (reason: no EUR/VAT checkout retrieved) | Z.AI, https://docs.z.ai/devpack/overview ; https://z.ai/subscribe (shell/menu only retrieved) |
| Kimi membership / Kimi Code | UNKNOWN in 2026-12-14 retrieval (reason: kimi.ai/membership/pricing body client-rendered, no amounts in retrieved text; kimi.com docs confirm new plans "pricing unchanged" and link to plan page, amounts not rendered) | UNKNOWN (same reason) | UNKNOWN (same reason; Extra Usage balance is shown in RMB per retrieved docs) | Moonshot/Kimi, https://www.kimi.com/code/docs/en/kimi-code/membership ; https://kimi.ai/membership/pricing |

MI-02 values for Kimi (list Plus $19 / Pro $39 / Max $99 / Ultra $199 with
annual $180/$372/$948/$1908, promo monthly $15/$31/$79/$159 flagged as
promo-vs-list), Z.ai entry "from $18/month", MiniMax multipliers, Copilot
$10/$39/$100, Cursor/X migration, and DeepSeek PAYG are LOCAL EVIDENCE
(references/research/2026-12-14-mi02-italy-subscription-inventory.md) and
were NOT re-retrieved as amounts in MI-03. Promo-vs-renewal for Kimi
(promo monthly alongside list) therefore remains a MI-02 local-evidence
conflict, not a 2026-12-14 verified renewal price.

## 4. NOT RUN / fetch-failed in MI-03 (no figure claimed)

- MiniMax M Plan prices: NOT RUN (reason: https://minimax.io/m-plan
  retrieved shell only 2026-12-14; retry of
  https://platform.minimax.io/docs/m-plan/intro failed ECONNRESET).
  MI-02 local evidence recorded tier multipliers 1x/3x/7.5x/11.5x with
  prices UNKNOWN — unchanged.
- DeepSeek subscription pricing: NOT RUN (reason: retry of
  https://api-docs.deepseek.com/quick_start/pricing failed ECONNRESET).
  MI-02 local evidence: no consumer subscription found, API PAYG USD only.
- Cursor/X Subscription current EUR/USD checkout: NOT RUN (reason: retry
  of https://cursor.com/pricing failed ECONNRESET). MI-02 local evidence:
  cursor.com/pricing redirects to grok.com; naming conflict recorded there.
- Google One terms VAT wording: NOT RUN (reason: retry of
  https://one.google.com/terms-of-service?hl=it-IT failed ECONNRESET);
  hence Google VAT treatment stays UNKNOWN in section 1.
- All authenticated checkouts (OpenAI, Anthropic, OpenCode Console,
  Google One subscribe flow, Kimi, Z.ai, MiniMax, Copilot, Command Code
  billing): NOT RUN — no operator session used. Required operator
  evidence to settle: dated checkout screenshot/export showing currency,
  tax line, total due today, renewal price and renewal date, per held plan.

## 5. Operator subscription status / actual paid price (local evidence only)

Local evidence (repo files, NOT 2026-12-14 retrieval; capturedAt dates in
the files govern):
- plan-allowances.json capturedAt 2026-11-22 (line 1): OpenCode Go
  priceUsdPerMonth 10 (Go, line 41), 40 (Go Plus, line 44),
  priceUsdPerMonthPerMember 20 (Teams, line 47) — these are LIST prices,
  not amounts paid; localAccountCount 1 for opencode-go (line 57).
- openai-codex: planDetectedBy "scripts/plan.mjs (JWT chatgpt_plan_type)"
  (references/plan-allowances.json:287), localAccountCount 1 (line 307);
  country catalog (local evidence,
  references/research/2026-12-09-country-subscription-catalog.md) recorded
  `node scripts/plan.mjs` -> {"openai":"plus","anthropic":"unknown"} on
  2026-12-09. No EUR amount, no invoice total in either file.
- anthropic: Max list $100 (line 334) / $200 (line 342); localState
  "native OAuth reported expired (invalid_grant) on 2026-10-31"
  (line 352); provider-index.json billingBoundary "native OAuth is
  expired locally" (local evidence). Plan identity UNKNOWN locally.
- google-antigravity localAccountCount 8 (line 379); plan per account
  not readable locally (country catalog, local evidence). Which Google
  AI tier (Plus/Pro/Ultra) any account holds: UNKNOWN.
- command-code localAccountCount 0 (line 407).
- Credential files: /root/.pi/agent/auth.json and /root/.pi/agent/ha.json
  EXIST (directory listing, 2026-12-14). Contents NOT READ in MI-03 per
  ticket rule; key names NOT RUN. Nothing about paid price can be derived
  from existence.
- Actual paid price per held subscription (any provider, any currency,
  incl VAT): UNKNOWN (reason: no invoice, receipt, billing export, or
  checkout total exists in the local evidence read; plan-allowances.json
  stores vendor list prices and allowances only). Required operator
  evidence: per-plan invoice/receipt export (vendor billing page or
  email receipt) showing charged total, currency, tax, period covered.
- Actual recurring cost total for the operator's stack: UNKNOWN (reason:
  sum of the above UNKNOWNs; no hypothetical USD->EUR conversion made).

## 6. Reconciliation of MI-02 VAT/EUR figures (explicit)

- OpenCode Go VAT: MI-02 "$12.20/$48.80 (22%)" CONFIRMED 2026-12-14 by
  primary retrieval (opencode.ai/go). Resolution: consumer incl-VAT
  headline vs $10/$40 pre-tax base — two presentations of the same list,
  both USD-denominated as rendered. Italy EUR total remains UNKNOWN.
- Google EUR: MI-02 "4.99 / 21.99 / from 99.99 EUR/mo" CONFIRMED
  2026-12-14 by primary retrieval (one.google.com/about/google-ai-plans,
  Italia). VAT inclusion and annual terms were not rendered then or now:
  UNKNOWN, not assumed incl-VAT.
- OpenAI EUR: MI-02 conflict (IT page no amounts vs Help USD list with
  EEA EUR multicurrency) REPRODUCED 2026-12-14: it-IT pricing page again
  rendered no amounts; Help 10421635 confirms EUR for EEA and that
  localized prices may differ from USD conversion. EUR checkout UNKNOWN.
- Anthropic: claude.com/it/pricing still quotes USD with taxes excluded
  (2026-12-14). Italy EUR checkout UNKNOWN.
- Kimi / Z.ai / MiniMax / Copilot / Command Code / Cursor EUR: unchanged
  UNKNOWN from MI-02; MI-03 adds only the retrieved USD list rows in
  sections 2-3 and the fetch-failure record in section 4.

## 7. Conflicts and caveats

- C-MI03-1: OpenCode consumer page shows USD-symbol incl-22%-VAT prices
  ($12.20/$48.80) while docs show pre-tax term totals; neither renders an
  EUR amount. Treating $12.20 as EUR would be fabrication.
- C-MI03-2: OpenAI Italy page (no amounts, client-rendered) vs Help USD
  list ($20 / $100/$200/$500) vs multicurrency EUR support. No EUR figure
  may be derived by conversion (Help itself warns localized prices may
  differ).
- C-MI03-3: Claude Italy page is a USD price list with taxes excluded;
  "Italy page" does not imply EUR checkout.
- C-MI03-4: Command Code cards carry "placeholder" markers and an unnamed
  "+ processing fee"; USD list is published, total checkout cost is not.
- C-MI03-5: Kimi promo monthly vs list (MI-02 local evidence) overlaps
  the 2026-12-14 plan rename ("pricing unchanged", kimi.com docs);
  renewal price for a promo subscriber is UNKNOWN.
- C-MI03-6: Google "from 99.99 EUR" Ultra is a floor across tiers, not a
  single SKU price; annual/multi-month totals not rendered.
- Version caveat: plan-allowances.json/provider-index.json local evidence
  is captured 2026-11-22 to 2026-12-06; operator plan identity (OpenAI
  "plus", Anthropic expired/unknown, 8 Antigravity accounts) is as
  recorded then, NOT re-detected 2026-12-14 (no plan detector run).

## Compact summary JSON

{"ticket": "MI-03 #275", "sources": ["https://one.google.com/about/google-ai-plans", "https://opencode.ai/go", "https://opencode.ai/docs/console/go/", "https://help.openai.com/en/articles/10421635-multicurrency-billing", "https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus", "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers", "https://chatgpt.com/it-IT/pricing/", "https://claude.com/it/pricing", "https://github.com/features/copilot/plans", "https://commandcode.ai/pricing", "https://docs.z.ai/devpack/overview", "https://z.ai/subscribe", "https://www.kimi.com/code/docs/en/kimi-code/membership", "https://kimi.ai/membership/pricing", "https://minimax.io/m-plan"], "unknown_fields": ["Italy EUR checkout incl VAT: OpenAI Plus/Pro, Anthropic all plans, OpenCode EUR total, Command Code (incl processing-fee amount), Z.ai per-tier, Kimi amounts, MiniMax prices, Copilot EUR/annual, Cursor/X", "Google VAT incl/excl treatment and annual/multi-month totals", "OpenCode incl-VAT 3/6/12-month totals and Teams incl-VAT figure", "Promo vs renewal price: Kimi, Google student offers, all others not rendered", "Operator actual paid price and actual recurring total per held subscription (no invoice evidence locally)", "Google Antigravity tier per account; Anthropic local plan identity"], "conflicts": ["OpenCode USD-symbol incl-VAT headline vs pre-tax term table (reconciled; EUR still UNKNOWN)", "OpenAI IT page renders no amounts vs USD Help list vs EEA EUR multicurrency", "Claude IT page quotes USD excl taxes", "Command Code placeholder markers + unnamed processing fee", "Kimi promo vs list (MI-02 local evidence) under plan rename", "Google Ultra 'from' pricing is a tier floor"], "blocked": false, "summary": "MI-03 complete as research: Google EUR 4.99/21.99/from-99.99 confirmed primary 2026-12-14; OpenCode $12.20/$48.80 incl 22% VAT and 3/6/12-mo pre-tax terms confirmed and reconciled with $10/$40 base; OpenAI/Anthropic/Copilot USD lists re-retrieved with Italy EUR checkout UNKNOWN (client-rendered/authenticated checkout, operator evidence required); Z.ai entry from $18 USD only, Kimi amounts not rendered; MiniMax/DeepSeek/Cursor retries NOT RUN (ECONNRESET/shell); operator actual paid prices UNKNOWN from local evidence (plan-allowances.json:41,44,47,287,307,334,342,352,379,407 list prices/counts only; auth.json/ha.json existence only, contents not read). No conversions fabricated."}
