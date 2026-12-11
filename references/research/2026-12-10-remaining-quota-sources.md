# Remaining-quota sources for the selector quota-policy gate (ticket #19 research leg)

Date: 2026-12-10 (online sources accessed 2026-12-11 on this host's clock).
Baseline: `dev` `cbef7d8`. Companion: `2026-12-10-quota-routing-destination-audit.md`
items C2/C4/C12 and minimal-work item 1.

## Question and gate contract being fed

Which live source can emit quota REMAINING (or exhausted) evidence per billing
domain on/for this host, fresh enough for `scripts/lib/selector.mjs` gate 7?
The consumer contract, from source (`selector.mjs:260-292`, tests
`selector.test.mjs:146-182`):

- Input is caller-supplied `quotaEvidenceByDomain[domain]` (domain = gateway
  prefix attribution, `scripts/quota.mjs:47-61`): `openai-codex`,
  `anthropic`, `google-antigravity`, `opencode-go`, or `unknown`.
- `exhausted === true` or `remaining === 0` FAILS the gate for every billing
  type, paid routes included, and this check precedes any freshness check:
  stale exhaustion evidence still closes a route, stale positive evidence
  never opens one.
- `remaining > 0` passes only when fresh for this operation
  (`reusableForRouting`/`fresh`/`acquiredInThisOperation` on the entry, or the
  caller's `quotaFreshThisOperation`); explicit `reusableForRouting: false`
  beats the top-level flag. This matches `scripts/lib/cache-policy.mjs:179-196`:
  quota-class evidence is reusable for a new automatic routing decision only
  when acquired in this operation.
- An opaque entry (present, no `remaining`/`exhausted`) passes only on a
  same-operation re-probe; no entry passes only for `api` billing.
- `remaining` is compared only to 0 and used as the `quotaPreservation`
  ranking axis, so the adapter must fix one unit (see Recommendation).
- Live today the gate is correctly `unknown`: `node scripts/quota.mjs
  --no-plan --json` key audit this run shows `remaining`/`exhausted` absent
  everywhere, and `fit select --role developer --billing subscription`
  returns `status=unknown`. `mapQuotaEvidence`
  (`scripts/lib/command-registry.mjs:564-586`) already forwards
  `remaining`/`exhausted`/`costEquivUsd` unchanged when a schema emits them.

Evidence status scale used below: **live-probed** (bounded read-only call this
run), **doc-only** (official docs/source read, no authenticated live call),
**absent** (no such surface).

## Candidate 1 — CPA Usage Keeper quota API

Status: **doc/source-only for authenticated quota reads; live-probed
unauthenticated**. No `CPA_USAGE_KEEPER_URL`/`CPA_USAGE_KEEPER_TOKEN` is set
in this shell (names checked, values never read). The service itself is up:
`scripts/doctor.mjs:25` configures `http://127.0.0.1:8080` as layer
`cpa-usage-keeper`; this run: `GET /healthz` -> 200 `{"status":"ok"}`,
`GET /api/v1/ping` -> 200, doctor layer `up`. Non-API paths (`/`, `/ping`,
`/openapi.json`, `/docs`) return the SPA HTML (200, `text/html`, 457 bytes),
so they are not API evidence. Authenticated paths without a session:
`GET /api/v1/usage/events`, `/api/v1/quota/history/x`,
`/api/v1/quota/auto-refresh/settings`, `/api/v1/quota/inspection`,
`/api/v1/version` -> all 401 `authentication required`.

Source evidence (fork checkout `/root/git/fork/Willxup/cpa-usage-keeper`,
HEAD `65449637`; running container `cliproxy-stack-cpa-usage-keeper-1`,
image `.../cpa-usage-keeper:sent1`, healthy — fork/image parity NOT RUN):

- Routes (`internal/api/quota.go`, registered on the admin-only group,
  `internal/api/router.go:153`): `GET /api/v1/quota/history/:auth_index`
  (+ optional `window_role`), `POST /api/v1/quota/cache`,
  `POST /api/v1/quota/refresh`, `GET /api/v1/quota/refresh/:auth_index`,
  `GET /api/v1/quota/inspection`, `GET/PUT /api/v1/quota/auto-refresh/settings`,
  `GET /api/v1/quota/reset-credits/:auth_index`,
  `GET /api/v1/quota/claude-reset-grants/:auth_index`. Supersedes the
  2026-12-08 note "no provider-agnostic remaining quota endpoint"
  (`2026-12-08-cpa-usage-keeper-surfaces.md:49-60`): the surface now exists
  but evolved, and the history route is still Codex-specific by name.
- Normalized observation (`internal/quota/types.go:98-113,86-96`;
  `internal/quota/service.go:126-133`): `CheckResponse{quota: QuotaRow[],
  observation: SubscriptionObservation}` where an observation carries
  `provider`, `auth_index`, `observed_at`, `freshness`
  (`fresh|stale|unknown`), `status` (`complete|partial|failed`), and
  `windows[]: {key, label, used, remaining, limit, unit, percent, reset_at,
  reset_semantics}`. `QuotaRow` (`types.go:128-148`) adds `remaining`,
  `remainingFraction`, `limit`, `usedPercent`, `allowed`, `limitReached`.
  Units are provider-normalized in `internal/quota/normalize.go` (e.g. Codex:
  `used` percent, `limit` 100, `remaining` = 100 − used, `:444`; Claude:
  remaining derived from utilization, `:525,550`).
- Provider registry (`internal/quota/registry.go:11-21`): `antigravity`,
  `codex`, `gemini-cli`, `claude`, `kimi`, `xai`. No `opencode-go` handler
  (grep: no match in `internal/quota/*.go`). This maps exactly onto this
  host's three opaque domains: `openai-codex`->`codex` (1 local account,
  chokepoint), `anthropic`->`claude`, `google-antigravity`->
  `antigravity`/`gemini-cli` (8 local accounts).
- Cache vs refresh (`internal/quota/refresh.go:43-60`, `quota.go` handlers):
  `POST /quota/cache` returns completed cached items only and triggers no
  provider request (a read-shaped POST); each `CachedQuotaItem` /
  `RefreshTaskResponse` carries `status`, `refreshed_at`, `expires_at`,
  `error`, `http_status_code`. `POST /quota/refresh` queues a live upstream
  fetch per `auth_index`; `GET /quota/refresh/:auth_index` polls the task.
  The Codex history route returns scheduler-maintained cycles
  (`first/last_remaining_percent` per cycle, `codex_quota_efficiency.go:77-93`).
- Auth caveat (doc/source-only, NOT live-probed): quota routes sit in
  `adminProtected`; the API-key viewer group serves only
  key-overview/activity/analysis (`router.go:155-161`). Standard sessions
  are cookie-transported (`internal/api/auth.go:466-470`); the existing
  `fetchKeeperObservations` Bearer-token read (`scripts/lib/telemetry-sources.mjs:216-239`)
  is therefore unproven against current Keeper auth, and no env token is
  configured. An adapter needs an operator-provisioned admin session
  mechanism; inventing one is out of scope here.

Freshness semantics: a completed `POST /quota/refresh` task read back in the
same operation is same-operation acquisition. Cache/history reads are
prior-operation acquisitions: per cache-policy they may fail-close on
exhaustion (selector checks exhaustion before freshness) but can never pass
positive remaining.

## Candidate 2 — CLIProxyAPI gateway endpoints

Status: **absent as a normalized remaining source; doc-only** (prior bounded
live audit 2026-12-08, `2026-12-08-cliproxyapi-surfaces.md`, still the latest
evidence; re-probing management endpoints needs credentials this run does
not use).

- `GET /v1/models` (and `?client_version=pi`): identity/effort metadata only,
  no quota fields. Live this run unauthenticated: `GET /v1/models` -> 401,
  `GET /healthz` -> 200 (gateway container `cli-proxy-api:v8.1.8-sent1` up).
- `GET /v8/management/credentials` exposes passive `quota`/`model_quotas`:
  only `observed_at` plus a `signals` string map copied from provider
  response headers (`internal/api/handlers/management/auth_files.go:798-833`
  in the local CLIProxyAPI checkout `54946fa3`). `ProviderSupportsQuotaObservation`
  covers only `claude`, `codex`, `devin` (`sdk/cliproxy/auth/quota_signals.go:17`);
  antigravity and API-key/openai-compat providers (where `opencode-go`
  rides, via prefix `go/`) return an empty observation — absence is not
  evidence. Signal values are provider header strings with undocumented
  units/semantics (remaining vs used vs reset).
- `GET /v0/management/quota/providers` returned 0 registered providers on
  2026-12-08; `POST /quota/fetch` is plugin-dependent and touches upstream,
  so it is not a read-only GET path and no provider was registered here.
- `cooldowns[].remaining_seconds` is retry backoff, not quota remaining,
  and the quota payload deliberately excludes cooldown fields.
- `GET /v0/management/usage-queue` pops records (destructive; rejected as a
  read path, D05 in `docs/architecture/improvement-pipeline-decisions.md`).

Online corroboration (2026-12-11): official management docs at
https://help.router-for.me/management/api describe the same management
surface; third-party plugin pages (e.g. quota-pacer) confirm normalized
quota is plugin-added, not core. CLIProxyAPI could at most contribute a
fail-close hint for codex/claude, never the positive-remaining pass.

## Candidate 3 — models.dev / OpenCode Console public APIs

Status: models.dev **live-probed absent**; OpenCode Go **doc-only, official**.

- models.dev `https://models.dev/api.json` fetched live this run (329
  providers): model objects carry `id`, `cost`, `limit` (context/output
  ceilings), `modalities`, reasoning metadata. A whole-document key scan
  finds exactly one quota-adjacent key, `limit`, and no `remaining`,
  `allowance`, or usage-consumption field anywhere. It is a static catalog,
  already consumed by `scripts/sources.mjs`; it cannot emit per-account
  remaining for any domain.
- OpenCode Console/Go publishes an official usage endpoint
  (https://opencode.ai/docs/console/go, "Usage" section, accessed
  2026-12-11): `GET https://opencode.ai/inference/go/v1/usage` with the Go
  API key returns `{usage: {rolling, weekly, monthly}}`, each
  `{status: "ok"|"rate-limited", percent: <used 0-100>, resetsAt}`.
  Unauthenticated probe this run: 401 (invalid/missing key); no key value
  was read or sent here, so the authenticated shape is doc-only.
  Semantics from the same page: one shared allowance across paid Go models;
  5-hour rolling window = 20% of monthly (starts at first use), weekly = 50%
  (resets Monday 00:00 UTC), monthly = 100% (billing cycle). This is the
  only public surface covering the `opencode-go` domain, which Keeper does
  not serve (Candidate 1) and CLIProxyAPI does not observe (Candidate 2).
  Caveats: percent is percent of each window's dollar cap, not a token
  count; with Extra Usage enabled a 100% window falls back to Console
  credits instead of blocking, so `rate-limited` means "included allowance
  exhausted", which is exactly gate-7 semantics, but the Extra Usage state
  is not in the response (policy note for #55, not solved here).

## Candidate 4 — computed remaining = published allowance − observed consumption

Status: **live-verified components; derivation is unsound for positive
remaining, sound only in one direction for `opencode-go`**.

Inputs that exist today:

- Ceilings: `references/plan-allowances.json` via `scripts/quota.mjs`
  (`allowanceFor`, `quota.mjs:69-104`). Only `opencode-go` is
  `dollar-metered` (per-model `monthlyUsd`, windows 5h 20% / week 50% /
  month 100%). `openai-codex`, `anthropic`, `google-antigravity` are
  `opaque` with `publishedTokens: null` — there is no numeric ceiling to
  subtract from, so computed remaining is undefined for three of four
  domains.
- Observed consumption: `scripts/usage.mjs` `collectUsage` aggregates Pi
  session JSONL per route/domain over trailing `5h/day/week/month` windows
  with `cost.total` (api-equivalent unless `totalFromProvider`);
  `planFit` (`usage.mjs:176-207`) already renders observed cost vs
  `monthlyUsd × window fraction` for dollar-metered models, marking
  unpublished models `+?`. `scripts/observed-usage.mjs` `aggregate` sums
  Beacon-log `cost_usd` per model (no domain windows, no window alignment).

Why positive computed remaining must not pass gate 7:

1. Coverage: Pi session logs on this host miss every other consumer of the
   same key/account (Claude Code/Codex/antigravity clients, other agents
   through the gateway, other machines). Observed spend is a lower bound;
   computed remaining is an upper bound and can read > 0 while the real
   allowance is exhausted.
2. Window alignment: `usage.mjs` windows are trailing `[now−span, now]`.
   The Go 5h window starts at first use and the monthly window is the
   billing cycle, so neither trailing sum is the vendor window.
3. Price basis: observed `cost` mixes peak/off-peak and api-equivalent
   pricing; `planFit` itself tolerates unpublished (`+?`) models, so the
   subtraction has holes exactly where models lack a published figure.

The one sound direction: if observed spend from this host's logs alone,
summed over a window that contains the vendor's current window, already
equals the vendor cap, the allowance is certainly exhausted. That requires
aligned window starts (computable for a Monday-00:00-UTC weekly window from
entry timestamps; not for the anchored 5h/monthly windows without a known
anchor) and complete-timestamp logs. Narrowed contract in the
Recommendation.

## Comparison

| Source | Domains covered | Emits remaining? | Units | Same-op freshness | Evidence status |
|---|---|---|---|---|---|
| Keeper quota observation | codex, claude, antigravity (+gemini-cli) | yes, normalized windows/rows | provider-normalized (percent-style; per-window `remaining`/`limit`/`unit`) | only via `POST /quota/refresh` + GET task poll in-operation; cache/history are prior-op | source-verified @ fork `65449637`; live unauth probes 200/401; authenticated path NOT RUN (no env credential) |
| CLIProxyAPI passive signals | codex, claude (+devin) partially | no — header strings, empty for antigravity/API-key providers | undocumented strings | observed_at of last proxied response | doc-only (2026-12-08 live audit); absent as normalized source |
| models.dev | none (static catalog) | no | context/output ceilings only | n/a | live-probed absent 2026-12-11 |
| OpenCode Go `/v1/usage` | opencode-go only | derived: 100 − max used percent | percent of window dollar cap | yes, single GET in-operation | doc-only (official docs; unauth 401 live-probed) |
| Computed allowance − observed | opencode-go only (others opaque) | arithmetic, not emitted today | USD | logs read in-op, consumption stale by construction | components live-verified; positive direction unsound |

## Recommendation

**Primary source: a Keeper quota-evidence adapter for the three opaque
domains, with the OpenCode Go `/v1/usage` GET as the same adapter's leg for
the one dollar-metered domain Keeper does not serve.** It is the only
candidate that emits normalized per-account remaining for
`openai-codex`/`anthropic`/`google-antigravity` today, and Go `/usage` is
the only official emitter for `opencode-go`. models.dev and CLIProxyAPI
emit no usable remaining and are excluded as sources.

**Fallback: computed exhausted-only evidence for `opencode-go`** (contract
below) when no Go key / Keeper session is provisioned, and no entry
(`unknown`) for every other domain. Fallback never emits positive
remaining from subtraction.

### Exact derivation contract (adapter output per domain)

One unit for all sources: `remaining` = percent points remaining in the
binding window, 0–100, so gate 7's `== 0` / `> 0` comparisons and the
`quotaPreservation` axis are meaningful across domains. Entry shape:

```
{ remaining: <0..100>, exhausted: <bool>, acquiredInThisOperation: <bool>,
  observedAt: <ISO>, source: "keeper-quota-refresh" | "keeper-quota-cache"
  | "opencode-go-usage" | "computed-observed-floor",
  unit: "percent-of-window", windows?: [{key, remainingPercent, resetsAt?}] }
```

Keeper leg (per `auth_index` supplied by the caller from the gateway
credential inventory, ADR 0001):

1. Same-operation acquisition: `POST /api/v1/quota/refresh
   {auth_indexes}` once, then poll `GET /api/v1/quota/refresh/:auth_index`
   with a bounded deadline until `status` is `completed`/`failed`.
   (`POST /quota/cache` is the read-only alternative but is prior-operation
   evidence: entry gets `acquiredInThisOperation: false`.)
2. From `RefreshTaskResponse.observation.windows[]`: per window,
   `remainingPercent = remaining/limit*100` when both present and
   `limit > 0`, else `remainingFraction*100`, else from
   `quota[]` rows (`remaining/limit*100`, `100 − usedPercent`). Windows
   with no remaining figure are ignored, never read as 0.
   `perAccountRemaining = min(remainingPercent over windows)`;
   an account with `observation.status === "failed"`, no usable window, or
   a failed task contributes no value (unknown, not 0).
3. Domain roll-up (gateway may serve any account in the domain):
   `remaining = max(perAccountRemaining over accounts with evidence)`;
   `exhausted = true` iff every account in the domain has evidence and
   `remaining === 0` (equivalently every account `limitReached`). Partial
   account evidence never emits `exhausted`.
4. Freshness: `acquiredInThisOperation: true` only when the refresh task
   completed during this operation; cache/history reads set it `false`
   (selector then fails closed on exhaustion and stays `unknown` on
   positive remaining — correct per cache-policy).
   `GET /quota/history/:auth_index` is Codex-only corroboration, never the
   primary input.

OpenCode Go leg (`opencode-go` domain, single shared allowance):

1. `GET https://opencode.ai/inference/go/v1/usage` with the already
   configured Go credential (never logged; 401/403 -> no entry).
2. `remaining = min(100 − percent)` over `rolling|weekly|monthly`;
   `exhausted = any(status === "rate-limited" || percent >= 100)`;
   `acquiredInThisOperation: true` by construction.
3. Known limitation recorded, not hidden: if Extra Usage is enabled the
   vendor falls back to Console credits at 100%, so `exhausted` means
   "included allowance exhausted" — gate 7 still closes by design; whether
   Extra-Usage workspaces should pass is a #55 policy decision.

Computed fallback leg (`opencode-go` only, exhausted-only):

1. Reuse `collectUsage` per-model window costs and `planFit` cells
   (`usage.mjs:176-207`); use the Monday-aligned weekly sum from entry
   timestamps where possible, trailing windows otherwise.
2. Emit `{exhausted: true, remaining: 0, acquiredInThisOperation: false,
   source: "computed-observed-floor"}` ONLY when observed cost for
   fully-published models in a window is >= that window's allowance
   (`monthlyUsd × fraction`, all models published, no `+?` hole).
   Otherwise emit no entry. Never emit positive `remaining` here.

Failure modes (all degrade to no entry = `unknown`, never to pass, except
the selector's existing `api` no-entry pass): Keeper env/session absent or
401/403 (notably: API-key-viewer credentials cannot read admin quota
routes); refresh task `failed` or poll deadline exceeded; provider not in
Keeper registry (`opencode-go` -> Go leg); Go key 401 or 403
EntitlementError (403 is entitlement, not quota — no entry, reason stays
in the adapter's own report, not in selector evidence); partial account
sets (no domain exhaustion claim).

### Minimal selector/apply wiring implied

1. New adapter `scripts/lib/quota-evidence.mjs` exporting
   `buildQuotaEvidenceByDomain({keeperAuthIndexes, goUsageFetcher,
   computedUsage, allowances, now}) -> {domain: entry}` implementing the
   contract above, reusing `fetchKeeperObservations`' bounded-fetch pattern
   (<=5 s, never throws) but for quota routes. No new TTL: it sets
   `acquiredInThisOperation` per cache-policy's quota class.
2. `scripts/lib/command-registry.mjs` `fit select` handler: merge adapter
   output over `mapQuotaEvidence(quota.doc, deps)` output (adapter wins per
   domain) before calling `selectRoute`; deps seam for tests next to the
   existing `quotaEvidenceByDomain` override (`command-registry.mjs:565,728`).
   `selector.mjs` itself needs no change. `scripts/quota.mjs` stays the
   ceiling publisher; optionally add the computed exhausted-only field to
   its JSON later under the same contract.
3. Provisioning decision before any live use (operator, not code): Keeper
   admin session transport for a headless reader, replacing/confirming the
   Bearer assumption in `telemetry-sources.mjs`, plus the Go key source.
   Until provisioned, the adapter returns `{}` and live behavior is
   unchanged (`unknown`) — fail-closed by construction.
4. Out of scope here, recorded for #19: pin-vs-quota precedence
   (selector pins still override a quota fail except gates 1–2, audit C5)
   and the `fit-intents` quota gate's missing exhaustion semantics (audit
   C3) both need the same adapter output as follow-up wiring.

## NOT RUN

- Authenticated Keeper calls (no credential configured; session/Bearer
  transport unverified live) and fork-vs-`sent1`-image parity.
- Authenticated OpenCode Go `/v1/usage` call with a real key.
- CLIProxyAPI management quota reads this run (doc-only from 2026-12-08).
- `scripts/health-probe.mjs`, any `/model-fit-apply` session, container
  test matrix (docs-only change), and browser research (Firecrawl search
  was sufficient for the public-doc legs).
