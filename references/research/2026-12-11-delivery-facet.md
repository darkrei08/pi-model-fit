# Delivery facet: may `sent` satisfy the ranking floor?

Date: 2026-12-11. Tickets: #92 (applied effort has no carrier), #93 (record the
post-clamp sent effort, closed), #103 (delivery confidence, closed). Decision
pending operator. This note changes no code and no schema.

## Recommendation

**Adopt A, narrowly: accept `sent` as a floor-satisfying, labeled state only
from a per-request carrier whose sent level exactly matches the assigned
effort. Rank it below `declared` and `verified`. Keep the aggregated
debug-log `sent` rows evidence-only.**

1. Wire #93's per-request rows in, not the aggregated counts: a row satisfies
   the floor only when `reasoning_effort_sent == assigned effort` for that
   request, route/model, and window.
2. Add delivery confidence as an ordering tier in `compareKey`
   (`scripts/rank-check.mjs`). Today it is only a pass/fail gate
   (`deliveryConfidence`, `scripts/lib/delivery.mjs:35-41`), so a `sent`
   candidate and a `verified` candidate would intermix by success/cost alone.
3. Never relabel: output stays `delivery=sent`, explanation says the backend
   application is unverified. `verified` stays reserved for a backend-applied
   observation, which does not exist in this stack (#92).

If the per-request wiring is not wanted, fall back to the shipped #103 state
(Option B below, with `declared` kept). Do not adopt the aggregated variant of
A. Do not adopt C as the whole plan: upstream stock has no carrier to wait
for, and the local patch already supplies the per-request field.

Ranking: **A (per-request) > B (evidence-only, shipped `declared` kept) > C
(wait)**. Pure B, which also removes `declared`, ranks below the shipped
state and is not recommended.

## Current state, verified in repo

| State | Factory | Satisfies `needsReasoning` floor today |
| --- | --- | --- |
| `verified` | backend-applied observation | yes |
| `declared` | a `sent` row exists and the route catalog declares the assigned level | yes, labeled |
| `sent` | a `sent` row exists, catalog does not declare the level | no (`delivery_sent_unverified`) |
| `none` | no delivery evidence | no |

- Consumer: `scripts/rank-check.mjs` only (import at line 22, call at lines
  202-211). `scripts/lib/selector.mjs` does not consume delivery at all
  (`grep -n delivery scripts/lib/selector.mjs` exits 1, checked 2026-12-11);
  it passes `row.effort` through unchanged.
- Input today is aggregated, not per-request: `sentRowsFor` reads
  `references/sent-effort-observations.json`, one row per upstream model from
  the gateway debug log window 2026-12-04 to 2026-12-08, with counts per
  level and literal request id `[--------]`
  (`references/research/2026-12-08-sent-effort-state.md` section 1). Two
  routes sharing an upstream model name would share the row.
- Existing weakness to fix under any A: the `declared` path never checks that
  a sent level equals the assigned effort. `deliveryConfidence` checks the
  catalog levels (`levels.includes(effort)`), not the sent row's levels
  (`scripts/lib/delivery.mjs:38-41`, `scripts/rank-check.test.mjs:24-25`).
- #103 baseline recorded 2026-12-09: `roles=15 assigned=15 insufficient=0`,
  12 at `delivery=declared`, 0 at `verified`
  (`references/research/2026-12-09-delivery-confidence.md`). Before #103,
  with `sent` evidence-only: 3 assigned, 12 insufficient (#93 note, section 5).

## Carrier check, 2026-12-11

- **Stock upstream CLIProxyAPI has no sent-effort carrier.** GitHub code
  search `ReasoningEffortSent repo:router-for-me/CLIProxyAPI` returned
  `total_count=0` on 2026-12-11 (`gh api search/code`). Latest tag listed
  that day: `v8.1.20`. The raw `main` file
  `https://raw.githubusercontent.com/router-for-me/CLIProxyAPI/main/sdk/cliproxy/usage/manager.go`
  (fetched 2026-12-11) shows `Record.ReasoningEffort` only, commented
  "stores the translated upstream thinking level", plus
  `Detail.ReasoningTokens`. #92 already showed that single string is mixed
  requested-or-sent depending on executor path, so it cannot be read as
  applied or even consistently as sent.
- **Local deployment does have a per-request sent carrier.** The patch in
  `references/patches/2026-12-09-cpa-reasoning-effort-sent.diff` adds
  `ReasoningEffortSent` (`reasoning_effort_sent`) captured at the applier
  call site, with a test asserting post-clamp `high` from requested `max`.
  `.ai/changelog.md` (2026-12-09 entry) records it built and deployed as
  `cli-proxy-api:v8.1.8-sent1` with Keeper migration
  `20261024_usage_event_reasoning_effort_sent`: a real request wrote both
  columns, and the sent column stays empty when no thinking config applied.
- **Applied still has no carrier anywhere.** Stock or local, the sent value
  is what the gateway put on the wire after its clamp. Community evidence
  recorded in `references/research/2026-12-08-community-evidence.md` shows a
  backend applying an effort item only partially (about 0.58x-0.67x the
  reasoning tokens of the same level sent directly). Sent is not applied.

## Options

### A. Accept `sent` as a weaker, labeled ranking state (recommended, per-request variant only)

- **Selector impact:** bare `sent` satisfies the floor, labeled `delivery=sent`,
  ordered below `declared` and `verified`. Candidates that fail today only on
  `delivery_sent_unverified` enter the ranked pool; in the #103 baseline every
  role already has a `declared` assignment, so the visible change is a larger
  ranked pool and a delivery-tier ordering, not new verdicts. Requires the
  exact-match check (`sent level == assigned effort`) that the `declared`
  path also lacks today.
- **False-confidence risk:** medium for the per-request variant, high for the
  aggregated variant. Per-request `reasoning_effort_sent` proves the level
  left the gateway for that request; it does not prove the backend honored
  it (partial application is documented above). The aggregated debug-log
  rows add three more gaps: per-model attribution shared across routes, a
  level distribution over a past window instead of the candidate's request,
  and no request id to join. The label mitigates reporting risk, not
  assignment risk: a role assigned on `sent` alone may run at a lower
  effective effort than its floor assumed.
- **What #93 records under A:** per-request usage rows from the Keeper,
  carrying `reasoning_effort` (requested/mixed, kept separate),
  `reasoning_effort_sent` (post-clamp), `reasoning_tokens`, model/route,
  request or trace id, and timestamp. The selector consumes only rows whose
  sent level equals the assigned effort, inside a stated freshness window.
  The aggregated JSON stays as historical evidence, not as a floor input.

### B. Keep `sent` evidence-only, never a ranking input

- **Selector impact:** two readings. Pure B removes the shipped `declared`
  exception too and reverts to the pre-#103 baseline: 3 of 15 roles assigned,
  12 reasoning roles `insufficient-evidence` (`delivery_sent_unverified` /
  `needs_reasoning_unverified`) until a `verified` carrier exists. Shipped B
  (bare `sent` evidence-only, `declared` satisfies) is the status quo:
  15 of 15 assigned in the #103 baseline, 12 of them on `declared`.
- **False-confidence risk:** lowest. Nothing is assigned on an unobserved
  backend application. The cost is availability, not correctness: roles stay
  unassignable indefinitely, because no `verified` carrier exists in this
  stack (#92 verdict: verified 0, clamped 0, unknown 159 probe rows).
- **What #93 records under B:** sent counts and the why-not code only, as
  shipped. No per-request sent column is consumed by the ranking, so there
  is nothing new to record; the existing aggregated observations suffice.
  Under pure B, `declared` rows also stop satisfying the floor and the
  #103 explanation text is removed.

### C. Wait for an upstream carrier

- **Selector impact:** identical to B until upstream ships, with no date.
  Checked 2026-12-11: stock `main` and `v8.1.20` carry no
  `reasoning_effort_sent` and no applied-effort echo; the only upstream
  effort field is the mixed-meaning `reasoning_effort`. Waiting also means
  carrying the local `sent1` patch forward (or dropping it) across upstream
  upgrades from `v8.1.8` toward `v8.1.20`, with the Keeper migration paired
  to the gateway build each time.
- **False-confidence risk:** lowest while waiting, but it buys no evidence.
  The enabling variant of C, turning on gateway `request-log`
  (`logs.request-log: false` in the deployment config per #92), would expose
  the exact outbound body per request at the cost of retaining full prompts
  and responses on disk. That is still a sent value, never an applied one.
- **What #93 records under C:** nothing new until upstream defines the field
  and its semantics per executor path; then #93 records that field verbatim,
  labeled by what upstream actually guarantees, after a re-check against
  #92's carrier table. If request-log is the chosen bridge, #93 records the
  outbound `reasoning_effort` per request id from the retained log, under
  an explicit retention decision by the operator.

## Decision needed

One choice for the operator; no code or schema change is made by this note:

- [ ] A: per-request `reasoning_effort_sent`, exact-match, `sent` satisfies
  the floor below `declared` (recommended).
- [ ] B: keep shipped state (`declared` satisfies, bare `sent` evidence-only).
- [ ] C: wait for upstream; accept B until a stock carrier ships.

## Sources

Repo, read 2026-12-11: `references/research/2026-12-09-delivery-confidence.md`,
`references/research/2026-12-08-applied-effort-observability.md` (#92),
`references/research/2026-12-08-sent-effort-state.md` (#93),
`references/research/2026-12-08-community-evidence.md`,
`references/research/2026-12-08-cpa-usage-keeper-surfaces.md`,
`references/patches/2026-12-09-cpa-reasoning-effort-sent.diff`,
`references/sent-effort-observations.json`, `.ai/changelog.md` (2026-12-09
entry), `scripts/lib/delivery.mjs`, `scripts/rank-check.mjs`,
`scripts/rank-check.test.mjs`, `scripts/lib/selector.mjs` (no delivery use).

Online, checked 2026-12-11: `gh api search/code?q=ReasoningEffortSent+repo:router-for-me/CLIProxyAPI`
(`total_count=0`); `gh api repos/router-for-me/CLIProxyAPI/tags` (top
`v8.1.20`); raw `sdk/cliproxy/usage/manager.go` on `main` via
`https://raw.githubusercontent.com/router-for-me/CLIProxyAPI/main/sdk/cliproxy/usage/manager.go`.
Issues #92, #93, #103 read via `gh api` (all closed).
