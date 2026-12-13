# #251 OI-05 — Zero-extra-spend fallback: per-provider billing contracts and synthetic exhaustion pins

Evidence date: **2026-12-13** (ticket date; every provider claim below carries the
date of the repo evidence it cites — see the source-date column).

## Pain header (verbatim)

> A route name containing free/go/subscription is not proof of included-quota billing; an exhausted subscription model must never silently fall back to usage-based billing, extra credits, unverified accounts, other pools, paid API routes, or opaque entitlements.

## Scope and hard limits

- **Synthetic exhaustion scenarios + mock evidence only.** All quota entries in
  the pinned tests are fixtures (`remaining`, `exhausted`, `billingPoolId`,
  `identityVerified`), never reads from a live account.
- **Paid inference NOT RUN.** No test or probe in this work sent a billable
  inference request.
- **Live exhaustion NOT RUN.** Live exhaustion was not exercised and is not
  claimed anywhere below; it stays blocked until the #192 environment legs are
  provisioned by the operator (`ready-for-human`).

## Per-provider billing contract table

Only sources already cited in this repository are used. Anything not present in
repo-cited evidence is marked `UNKNOWN / NOT VERIFIED` with the missing source
named; no provider term, quota, price or fallthrough behavior is invented here.

| Provider / route family | Billing boundary (repo evidence) | Included-quota evidence state | Fallthrough on exhaustion | Primary source already cited in this repo | Source date |
|---|---|---|---|---|---|
| OpenAI ChatGPT / Codex subscription (`openai-codex/`, gateway `cliproxyapi/gpt-`) | Opaque subscription account; Codex and ChatGPT Work share one allowance. API list price is a **separate** boundary. | Plus: 5h + weekly windows; Pro: weekly only; **no published token numbers** — quota `UNKNOWN`/`UNVERIFIED`. | `UNKNOWN / NOT VERIFIED` — no repo-cited primary source states a Codex→API fallthrough on exhaustion. Missing source: an OpenAI primary doc stating post-allowance billing behavior. | `references/provider-index.json` (`openai-codex`, accessDate 2026-11-23, sources `openai-models`, `openai-pricing`, `codex-issue-62195`); `references/plan-allowances.json` refreshes 2026-11-20 / 2026-11-22 ("Opaque plans (Codex Plus…) still publish no token quota"); `references/source-index.md` 2026-12-06 (OpenAI API pricing "separate from ChatGPT/Codex subscription quota") | 2026-11-23 (provider index); 2026-11-22 (plan allowances); 2026-12-06 (source index) |
| OpenCode Go subscription (`opencode-go/`, gateway `cliproxyapi/go/`) | One dollar-metered key; native and `cliproxyapi/go/` routes share it. Published windows: 5h = 20%, week = 50%, month = 100% of each model's monthly USD allowance where published. | Dollar-metered allowance accounting is published (high confidence); **free Go routes quota `UNKNOWN`** (no monthly figure published). Fresh positive quota authorizes only with a verified, attributed billing pool in this repo's selector (`identityVerified === true` + `billingPoolId`, #252). | `UNKNOWN / NOT VERIFIED` — no repo-cited source states billing behavior past the included allowance (extra credits, PAYG switch, or hard stop). Missing source: OpenCode Go terms stating post-allowance behavior. | `references/provider-index.json` (`opencode-go`, accessDate 2026-11-22); `references/source-index.md` 2026-11-22 and 2026-12-06 rows for `https://opencode.ai/docs/console/go/`; inference catalog `https://opencode.ai/inference/go/v1/models` cited 2026-11-21 / 2026-11-22 / 2026-12-06 (catalog listing only — "high for listing; entitlement, inference and quota UNKNOWN") | 2026-11-22 (provider index, Go pricing pass); 2026-12-06 (source index re-verification) |
| Command Code (`command-code`) | GOAT included allowance only. Go plan Provider API is **extra-credit metered and excluded** under zero-spend. | GOAT includes Provider API up to $100/mo credit value ($20 rolling 5h, $50 rolling 7d); Go includes none (extra credits required). Per-model allowances **not published**; `monthlyUsd` stays null until verified per-model. | Extra-credit metering on the Go plan is itself the excluded paid path — it is **not** a subscription fallback this repo may select. Whether any automatic switch occurs upstream is `UNKNOWN / NOT VERIFIED`; missing source: a Command Code primary doc stating automatic fallthrough (none cited). | `references/plan-allowances.json` (`command-code`, `evidenceRefreshedAt` 2026-12-11) citing `https://commandcode.ai/docs/resources/usage-limits` and `https://commandcode.ai/docs/provider` | 2026-12-11 |
| Free routes (OpenCode Go free models; OpenCode Console free models) | Cost-0 catalog rows exist (e.g. `beam-free`, `hy4-flash`, `iceman-contributor-free`, `longcat-2.5-free`; Console `tinsel-alpha-free` cost 0). Console PAYG credits are a **distinct** boundary from the Go subscription. | Entitlement, inference and quota **`UNKNOWN`** for the Go free routes; Console free models are **limited-time and region-limited**, quota `UNKNOWN`. A `free` name or `$0/$0` price is catalog metadata, not subscription entitlement. | `UNKNOWN / NOT VERIFIED` — no repo-cited source states what happens when a free route is unavailable (region block was observed 2026-12-06 for `tinsel-alpha-free`, HTTP 403 `RegionError`). Missing source: a provider primary doc stating free-route exhaustion/fallback behavior. | `references/source-index.md` 2026-11-22 (Go free routes via `https://opencode.ai/inference/go/v1/models`, entitlement UNKNOWN) and 2026-12-06 (Console catalog `https://opencode.ai/inference/v1/models`, `https://opencode.ai/docs/console/models`); `references/provider-index.json` (`opencode-console`, accessDate 2026-12-06; `opencode-go` caveat "free-route quota UNKNOWN") | 2026-11-22 (Go free routes); 2026-12-06 (Console free models) |
| CLIProxyAPI pools (gateway `cliproxyapi/*`, `cliproxyapi/go/*`) | Each route bills the **upstream credential domain**; the gateway prefix is a routing declaration, not entitlement. `/billing` reports gateway spend, not upstream subscription quota; `/models/accessible` proves caller-scoped routing permission only. | Quota `UNKNOWN` (inherited from the upstream domain; gateway publishes none). Per-pool identity is enforced by this repo's selector: a row naming a billing pool is authorized only by that pool's evidence — another pool's remaining quota never authorizes it (`scripts/lib/quota-verdict.mjs`). | `UNKNOWN / NOT VERIFIED` — upstream gateway retry/failover behavior (e.g. switching pool or balance) is not verified from this repo and cannot be constrained here. Missing source: gateway-side failover contract evidence in repo-cited docs (see also `references/research/2026-12-11-cmiar-audit.md` row 10). | `references/provider-index.json` (`cliproxyapi`, accessDate 2026-11-22); `references/source-index.md` 2026-11-22 rows for CLIProxyAPI user/management API docs; `references/subscription-gateway-evidence.md` (gateway checklist, evidence-states table) | 2026-11-22 |
| Paid API routes (metered direct API, e.g. DeepSeek direct, OpenCode Console PAYG) | Separate metered boundary with positive per-token prices; distinct from every subscription allowance above. | No included capacity to exhaust; absence of a quota entry passes **only** under explicit `billing=api`. An emitted `remaining=0`/`exhausted=true` still fails closed for every billing type. | Not a fallback: selectable only when the caller explicitly chooses `billing=api`/`any` **and** the row carries positive metered price or api/metered plan evidence. Under `billing=subscription` the entitlement gate fails on `plan=api`/`none`. | `references/provider-index.json` (`deepseek` direct API vs Go dollar boundary, accessDate 2026-11-23; `opencode-console` PAYG boundary, 2026-12-06); selector billing/entitlement gates in `scripts/lib/selector.mjs` | 2026-11-23 (direct API); 2026-12-06 (Console PAYG) |

Reading rule for the whole table: tier names (`go`, `plus`, `pro`, `free`,
`api`) are normalized families in this repo, not vendor SKU names, and quota
stays `UNKNOWN` for every opaque subscription — no token number is derived from
API prices (`references/provider-index.json` caveats).

## Synthetic exhaustion evidence (committed tests)

Fixture (mirrors the 2026-12-13 parent probe, scratch deleted): `health: "ok"`
rows, FRESH listing provenance, quota entries fresh in this operation
(`acquiredInThisOperation: true`), exhausted `opencode-go` pool-go
(`remaining: 0`, `exhausted: true`, `identityVerified: true`,
`billingPoolId: "pool-go"`, #252).

| Scenario | `selectRoute({requirements:{billing:"subscription"}})` | `explainFit({intent:"subscription-only"})` |
|---|---|---|
| pool-go row (exhausted subscription pool) | Rejected — `quota-policy: fail … quota-exhausted` is the `primaryReason` | Rejected — `quota-evidence: fail … quota-exhausted` is the `primaryReason` |
| Metered paid api route (fresh domain quota 50) | Rejected — `entitlement: fail`, `plan=api is not a detected subscription plan` | Rejected — `subscription-plan: fail` (same plan evidence) |
| Free route (`$0.00/$0.00`, `plan=none`) | Rejected — `entitlement: fail`, `plan=none is not a detected subscription plan` | Rejected — `subscription-plan: fail` |
| Opaque pool entry (`kind:"opaque"`, no admission evidence) | Rejected — `quota-policy: unknown` (opaque never treated as included capacity) | Rejected — `quota-evidence: unknown` |
| Different verified pool-other, fresh `remaining: 80`, `identityVerified`, `billingPoolId: "pool-other"` | **Selected** — the only eligible candidate | **Selected** — the only passing candidate |

Parity: pass/fail per route and the why (exhaustion named, plan failure named,
opaque unknown named) agree across both surfaces; only the gate names differ
by design (`entitlement`/`quota-policy` in the selector,
`subscription-plan`/`quota-evidence` in explain). Pinned in
`scripts/selector.test.mjs` (#251 tests), `scripts/fit-intents.test.mjs`
(#251 parity test) and `scripts/quota-verdict.test.mjs` (#251 differential
tests: exhaustion fails for `subscription` **and** `api` billing in both,
cross-pool quota is `unknown`, opaque/stale positive quota is `unknown`).

Explicit-choice control: the same fixture under `billing:"any"` selects the
paid metered route. That is the caller's explicit choice, not a silent
subscription fallback — pool-go still fails closed on `quota-exhausted`.

Fail-closed control: with pool-other removed, `billing=subscription` selects
nothing (`selected: null`); an all-fail subset reports `unavailable`.

**Code fix: none.** Every pinned scenario passed against the current code on
`dev` baseline `75d9cfb` (#252 billing-pool identity merged); per the ticket,
production code was changed only if a pinned scenario went red — none did.

## NOT RUN

- Paid inference: **NOT RUN** (no billable request was sent).
- Live exhaustion: **NOT RUN** — blocked on #192 environment legs
  (operator, `ready-for-human`). No live quota, entitlement or fallthrough
  behavior is claimed in this note.
