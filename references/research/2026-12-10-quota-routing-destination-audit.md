# Quota-routing destination audit (ticket #19)

Audit date: 2026-12-10. Baseline: `dev` at `11a2c16` plus README commits
(`98f8a13` HEAD at audit time). Method: criterion-by-criterion against current
code in this repository, plus bounded live read-only runs on this host
(no live inference probe, no Keeper call, no config write was performed).
Secrets: only versions, endpoints, layer/env names and counts are recorded;
no credential or token value was read or printed.

## Destination under audit (issue #19)

> A routing configuration that keeps every role on a route that answers: it
> detects an exhausted quota window, moves the affected per-family primary,
> and records why, without a human editing the matrix by hand.

Decomposed into the audit criteria below. Verdict scale: MET (implemented
and reachable on the live path), PARTIAL (implemented in one component but
not connected end-to-end, or reachable only with a human trigger / stale
evidence), BLOCKED (the deciding input or the writer does not exist today).

## Per-criterion findings

| # | Criterion | Verdict | Evidence (file:line) | Exact missing piece |
|---|---|---|---|---|
| C1 | Eligibility gates run before ranking; unknown evidence never passes; no eligible row yields an explicit verdict, never a silent pick | MET (library) | `scripts/lib/selector.mjs:158` (`GATE_ORDER`: identity, runtime-listing, capabilities, context-output-floors, billing-domain, entitlement, quota-policy, runtime-health, then intent gates); status `unknown`/`unavailable` when nothing passes (`selector.mjs:512-518`); pins rejected only at gates 1-2 (`selector.mjs:495-502`) | None inside the selector. Reachability on live rows fails at C4/C8 below. |
| C2 | Quota-policy gate: explicit `remaining: 0` or `exhausted: true` closes the route for every billing type, paid routes included; positive remaining passes only when fresh this operation; opaque entry without re-probe stays unknown; no entry passes only for `api` billing | MET (library) | `scripts/lib/selector.mjs:269-292` (`quotaVerdict`; the exhaustion fail at `:275-276` precedes any billing branch, fresh check at `:279-288`, api no-entry pass at `:290`); freshness helper `quotaFresh` at `selector.mjs:260-267`; tests `scripts/selector.test.mjs:146-181` (exhausted api route fails, stale remaining stays unknown, fresh remaining>0 passes, `costEquivUsd` passthrough) | None inside the selector. It consumes caller-supplied `quotaEvidenceByDomain` (`selector.mjs:330,355`) which nothing live supplies (C4). |
| C3 | `fit-intents` quota gate detects exhaustion | PARTIAL | `scripts/lib/fit-intents.mjs:214-224` (`quotaGate`): passes iff freshness `reusableForRouting === true`, else unknown; appended to every intent in `explainFit` (`fit-intents.mjs:274`) | The MF-10 explain path has no `remaining`/`exhausted` semantics at all: a fresh-but-exhausted domain passes this gate. Exhaustion detection lives only in the MF-13 selector (C2), which `explainFit` does not use. |
| C4 | A live source literally emits `remaining` (or `exhausted`) per billing domain today | BLOCKED | `scripts/quota.mjs:69` (`allowanceFor`) and `:111` (`buildQuotaSnapshot`) emit published allowances only (ceiling USD, windows, plan, accounts); header contract `quota.mjs:1-4` ("never token quotas; a plan that publishes nothing stays UNKNOWN"). Live run below confirms no `remaining`/`exhausted` key in any domain or role allowance. `scripts/lib/command-registry.mjs:564-586` (`mapQuotaEvidence`) copies `remaining`/`exhausted`/`costEquivUsd` only when a future quota schema literally emits them, so the mapped live evidence is `{}` (stated at `command-registry.mjs:555-563`) | No live remaining source on this host. Keeper read path exists (`scripts/lib/telemetry-sources.mjs:10` env names `CPA_USAGE_KEEPER_URL`/`CPA_USAGE_KEEPER_TOKEN`, `:216-219` returns `absent` when either is unset) but zero Keeper env vars are configured here (see Verification), and the Keeper usage-event surface is consumption history, not remaining quota: quota surfaces are provider-specific histories with "no provider-agnostic remaining quota endpoint" (`references/research/2026-12-08-cpa-usage-keeper-surfaces.md:49-60`). A per-domain adapter (Keeper quota-history per `auth_index`, or gateway) must emit the field before C2 can fire live. |
| C5 | Selector ranking moves the affected per-family primary when its quota is exhausted | PARTIAL | Ranking is per role over matrix rows with `quotaPreservation` = emitted remaining (`selector.mjs:443-452`, axis list `:168`); quota evidence is keyed by billing domain (`quotaEvidenceByDomain[domain]`, `selector.mjs:270`), domain derived from the gateway prefix (`scripts/quota.mjs:38-46`) | The move is computed and printed only: `fit select` is registered `readOnly: true` with "zero writes" (`scripts/lib/command-registry.mjs:78` and header `:15`), and the selector module states "No writes" (`selector.mjs:1-4`). No writer consumes `selectRoute` output to rewrite pi-ext-roles aliases, gentle-pi `models.json`, or HA group order (C6/C7). Also, a pin naming an exhausted route still wins: only identity/listing failures reject a pin (`selector.mjs:495-509`), so a quota-exhausted pinned primary is reported `selected-by-pin`, not moved. |
| C6 | `/model-fit-apply` + `ha.json` failover groups move the primary to a route that answers | PARTIAL | Apply path is real and fail-closed: `validationError` (`scripts/lib/runtime-refresh.mjs:126-153`), `applyMatrixToConfig` merges groups preserving unrelated fields/order and refuses blocked/empty groups (`runtime-refresh.mjs:163-184`), transactional session apply with rollback (`runtime-refresh.mjs:213-249`); extension wiring at `extensions/pi-model-fit.ts:906-917,923-940`, interactive-only refusal at `:929-931`, startup uses cache only (`:915`, `:946`) | Detection feeding the apply is catalog listing, not quota or inference: in `scripts/preflight.mjs:102-124` an entry is `reachable` iff its id is in `pi --list-models` output (`:111`), `selected` is the first reachable entry in existing group order (`:116`), and the snapshot declares `catalogVisibilityOnly: true` (`:172`). A quota-dead but listed primary stays first and stays selected. The apply also requires an interactive human command; session-start never probes. |
| C7 | `agent-routing` apply path propagates a moved primary to every role surface without hand-editing the matrix | PARTIAL | `scripts/agent-routing.mjs:316-324`: `--apply` writes gentle-pi `models.json` with a dated `.bak-agent-routing-<timestamp>` backup, refuses when a profile pin or active profile owns routing; desired content computed without writing at `:107-113` (`computeDesiredAssignments`), shared with `--preview` | Its source of truth is the static pi-ext-roles role files and aliases (`collectRoleModels`, `resolveRoleRoute` in `agent-routing.mjs`), not the selector, quota, or health probe. A human must still edit the role/alias matrix first; `--apply` only propagates that edit. Selector output is never an input here (the selector only reads pins back through this module's helpers, `selector.mjs:18-24`). |
| C8 | Exhaustion/death is detected live per family, so "keeps every role on a route that answers" is checkable | PARTIAL | Detector exists and is read-only: `scripts/health-probe.mjs:16` dead-pattern (usage limit / 429 / `RESOURCE_EXHAUSTED` / cooldown / auth), exact nonce+model+effort+finish validation (`:100-145`), per-family rollup via `attributeDomain` (`:45`, `:148-169`), fail-closed exits 2 on UNKNOWN / 1 on dead (`:184-187`); "never writes" (`health-probe.mjs:2-3`) | Nothing feeds the probe snapshot into the selector or the HA apply: matrix rows carry no health field, so gate 8 is `unknown` on every live row (`selector.mjs:294-310`, live run below), and its only callers are docs/manual CLI (`SKILL.md`, `README.md`). Detection exists; the loop detector -> selector -> writer does not. |
| C9 | The move is recorded with its reason and a date, never applied silently | PARTIAL | Ephemeral recording is thorough: per-candidate `primaryReason` and `pinNotice` (`selector.mjs:437,489-509,559,572`), rendered by `fit select` text output (`command-registry.mjs:639-678`); health-probe evidence carries `observedAt` per route (`health-probe.mjs:106-117`); agent-routing writes a dated backup (`agent-routing.mjs:324`); HA apply notifies the applied route (`runtime-refresh.mjs:249`) | No persistent gate-decision record joins detector -> decision -> writer: `fit select` writes only to stdout, `applyMatrixToConfig` persists only `name`/`entries`/`cooldownMs` per group (`runtime-refresh.mjs:176-182`) with no reason field, and the selector explicitly documents "no selector-switching history, no churn log" (`selector.mjs:144-152`). The dated JSONL reason log decided in issue #23 (per issue #19 notes) is not implemented. |
| C10 | No human edits the matrix by hand; the gate fires without a human trigger | BLOCKED | Every write path requires an explicit human action: interactive `/model-fit-apply` (`extensions/pi-model-fit.ts:929-931`), `routes apply --apply` / any apply-capable command (`command-registry.mjs:784-806`), manual `health-probe.mjs` CLI | There is no composing gate runner in this repo: no scheduler/timer invokes detector -> selector -> applier, the selector writes nothing (C5), and session-start deliberately never probes (`extensions/pi-model-fit.ts:913-915`). Per issue #23 the per-family gate owner is the CLIProxyAPI Pi extension, which is outside this repository and not wired to this selector. |
| C11 | A moved primary returns when its window recovers, without flapping | BLOCKED | Issue #19 lists recovery as "Not yet specified"; the selector documents hysteresis/cooldown as not implemented, with a named trigger (>=3 alternations on unchanged evidence in timestamped history owned elsewhere) at `selector.mjs:144-152` | No recovery rule and no timestamped selection history exist. The validated-probe recovery signal decided in issue #22 is partially embodied by `health-probe.mjs` for primaries, but nothing consumes it to un-move a primary. |
| C12 | Quota evidence is stale-safe: only same-operation acquisition may feed an automatic decision | MET (library) | `scripts/lib/cache-policy.mjs:179-196`: quota class is reusable only when acquired in this operation; `fit-intents.mjs:214-224` and selector `quotaFresh` (`selector.mjs:260-267`) both enforce it; explicit `reusableForRouting: false` beats the top-level flag (`selector.mjs:262`, tested `selector.test.mjs:157-168`) | None in code. Live effect is negative: because no source emits remaining (C4), the correct live verdict today is `unknown`, demonstrated below. |

## Live verification (bounded, read-only)

Host state was probed with read-only commands only; no probe inference was run
and no file was written.

1. Keeper environment: `CPA_USAGE_KEEPER_URL` / `CPA_USAGE_KEEPER_TOKEN`
   (names only) — count of matching env vars on this host: **0**. Per
   `telemetry-sources.mjs:216-219` the Keeper read returns `absent`.
2. `node scripts/quota.mjs --no-plan --json` key audit (python one-liner over
   the JSON): top keys `activeGroup, capturedAt, domains, groups, plan, roles`;
   domain entry carries `kind/plan/accounts/chokepoint/localState/
   billingBoundary/source/configuredCredentials`; role allowance keys carry
   ceilings (`monthlyUsd`, `window5hUsd`, `weekUsd`, `publishedTokens`, prices);
   **`remaining`/`exhausted` present anywhere: False / False.** This is the
   C4 blocker observed directly, not inferred.
3. HA shape without secrets (same JSON, counts only): active group
   `development`; 7 groups (`development` 12 entries, `scout` 7, `fast` 6,
   `research` 10, `summary` 8, `testing` 11, `reviewer` 11). Entry order is
   the curated failover order; nothing in this repo reorders it by quota.
4. `node scripts/model-fit.mjs fit select --role developer --billing subscription`
   (exit 0), head:
   `fit select: status=unknown role=developer billing=subscription` /
   `Selected: none - status=unknown` / gates show `entitlement=pass`
   (detected plan `plus`) but `quota-policy=unknown - no quota evidence for
   domain=openai-codex (no entry emitted by its source); quota unknown` and
   `runtime-health=unknown - no runtime-health field on row`. The selector
   correctly refuses to auto-select on live evidence (C1/C2/C12 working;
   C4/C8 blocking).
5. `node scripts/model-fit.mjs fit select --billing api` (exit 0), head:
   `status=pinned`, `eligible=0`, selected route reported via pin override
   with `quota-policy=pass` only because api billing has no included capacity
   (`selector.mjs:290`) while `runtime-health=unknown` blocks every other row.
   Confirms C5's pin-precedence caveat and that no live row currently passes
   all gates.
6. `npm run package:check` — exit 0 (`package metadata check passed`),
   before and after this document was added. `node --test scripts/selector.test.mjs`
   — 24/24 pass, exit 0 (the C2 semantics evidence cited above).

Not run: `scripts/health-probe.mjs` live (it spends real inference/quota per
primary and is not needed to prove C8's wiring gap, which is structural), and
no `/model-fit-apply` session (the open #13 residual in `.ai/todo.md`).

## Trajectory: what already landed since the map was charted

The decision half of the destination is largely built: deterministic
quota-aware selection with the exact exhaustion semantics the map asked for
(C1, C2, C12), a fail-closed HA apply transaction (C6), and a strict
per-family health classifier (C8 detector half). What did not land is the
closed loop: a live `remaining` source (C4), a writer that consumes selector
or probe output (C5-C7), a persistent reason record (C9), an automatic
trigger (C10), and a recovery rule (C11). Each component is individually
honest about its boundary ("no writes", "catalog visibility only",
"never writes", "no history"), so the destination fails at the joins,
not inside any single file.

## Verdict

**Destination NOT MET.** On this host today, no source emits `remaining`, so
the quota gate correctly stays `unknown`; even with synthetic `remaining: 0`
evidence the selector would only report the move (and a pin would override
it), while the two real writers act on catalog listing and on hand-edited
role files respectively.

### Minimal remaining work (in dependency order)

1. **Live remaining source (unblocks C2/C4).** Configure the Keeper env pair
   (`CPA_USAGE_KEEPER_URL` + `CPA_USAGE_KEEPER_TOKEN`) or build a per-domain
   adapter over the Keeper quota-history / gateway surfaces, emitting
   `{remaining, exhausted, acquiredAt}` per billing domain from
   `scripts/quota.mjs`; `mapQuotaEvidence` already forwards such fields
   unchanged. Provider-specific window semantics still need the issue #22/#55
   policy decisions recorded on the map.
2. **Feed detection into the selector (unblocks C8).** Map the health-probe
   per-family verdict (or the new quota source) into `quotaEvidenceByDomain`
   and the runtime-health gate input, so live rows stop being `unknown` at
   gate 8.
3. **Decide pin vs quota precedence (unblocks C5).** A pin failing
   quota-policy must not win if the destination is to hold for pinned roles;
   today only identity/listing reject a pin (`selector.mjs:495-509`).
4. **One composing applier (unblocks C5/C6/C7/C10).** A single bounded,
   gated command (owner per issue #23) that runs detector -> selector per
   role/family and writes the HA group order and/or alias targets with dated
   backups and fail-closed behavior on `unknown` — replacing today's two
   disconnected, human-triggered writers. Explicit authorization stays;
   automation means no hand-editing, not no consent.
5. **Persistent reason record (unblocks C9).** Append-only dated JSONL
   `{date, role, family/domain, from, to, gate evidence, source freshness}`
   written by the applier, with rotation/audit ownership decided.
6. **Recovery + hysteresis (unblocks C11).** Validated-probe return rule
   (issue #22) plus the alternation trigger already named at
   `selector.mjs:144-152`.
7. **End-to-end verification.** One live `/model-fit-apply` run in a
   restarted session (open #13 residual) and one exhaustion drill (live 429
   or fixture) proving detector -> move -> reason record -> recovery.

## Appendix: close-out re-audit (2026-12-11)

Close-out date: 2026-12-11. Base audited here: `dev` at `cbef7d8` (this
worktree HEAD). Verdict scale unchanged (MET / PARTIAL / BLOCKED).

Basis and its limit, stated explicitly: the wave-2 result for ticket #19
(commit `2c997a7`, "feat(quota): wire remaining-quota adapters and gated
exhaustion move (#19)", on isolated branch
`pi-extensible-workflows/d0fee7f0-df6e-4be3-b5ee-6cbe75bfdd22/aad4491ac0acc221`)
is **not an ancestor of this base** (`git merge-base --is-ancestor 2c997a7
HEAD` fails) and its new file `scripts/lib/quota-remaining.mjs` is absent
from this tree. The wave-2 code was therefore read only through the commit
object (`git show 2c997a7:...`) and the truncated wave-2 summary supplied
with this ticket; every verdict below is grounded in file:line evidence
from **this** tree (`cbef7d8`), with the wave-2 effect listed separately as
unmerged. No wave-2 test was re-run here (its files do not exist in this
tree); the summary claim "GGA pre-commit PASSED" for `2c997a7` is reported,
not independently verified in this audit.

### Live verification in this close-out (bounded, read-only)

1. Env names only (values not read/printed): `CPA_USAGE_KEEPER_URL`,
   `CPA_USAGE_KEEPER_TOKEN`, `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES` (new,
   required by the wave-2 Keeper leg) and `OPENCODE_API_KEY` (wave-2 Go leg)
   are **all absent** on this host (0/4 present). Neither wave-2 adapter can
   emit evidence live here today.
2. `node scripts/quota.mjs --no-plan --json` key audit: `remaining` present:
   False; `exhausted` present: False (unchanged from the 2026-12-10 audit).
3. `node scripts/model-fit.mjs fit select --role developer --billing
   subscription` (exit 0): `status=unknown`, `quota-policy=unknown - no
   quota evidence for domain=openai-codex` and `runtime-health=unknown - no
   runtime-health field on row`. The selector still correctly refuses to
   auto-select on live evidence in this tree.
4. `npm run package:check` - exit 0 (`package metadata check passed`),
   before this appendix was written; re-run after writing (see commit).
5. Not run: no live Keeper call (wave-2's Keeper leg is a POST
   `/api/v1/quota/refresh` plus polls, i.e. a state-changing trigger, which
   the read-only-GET constraint for host endpoints forbids in this audit),
   no `/model-fit-apply` session, no health probe.

### Per-criterion close-out verdicts (this tree, `cbef7d8`)

| # | Criterion | THIS-tree verdict | Evidence in this tree (file:line) | Wave-2 `2c997a7` effect (unmerged, not live-verified) |
|---|---|---|---|---|
| C1 | Eligibility gates before ranking; unknown never passes; no eligible row yields an explicit verdict | MET | `scripts/lib/selector.mjs:158` (`GATE_ORDER`), explicit `unknown`/`unavailable` when nothing passes (`selector.mjs:514-518`), live run in (3) above refuses to pick | Unchanged |
| C2 | Quota-policy gate semantics (explicit exhaustion closes every billing type; fresh positive passes; opaque/stale unknown; no-entry passes only for `api`) | MET (library) | `scripts/lib/selector.mjs:269` (`quotaVerdict`), exhaustion fail before any billing branch (`selector.mjs:275-276`), freshness at `:278`, api no-entry pass at `:290`; freshness rule `quotaFresh` at `selector.mjs:260-267` | Unchanged semantics; wave-2 would finally *feed* it (see C4). The gate itself was already exact |
| C3 | `fit-intents` quota gate detects exhaustion | PARTIAL | `scripts/lib/fit-intents.mjs:214-224`: passes iff `reusableForRouting === true`; no `remaining`/`exhausted` semantics; appended at `fit-intents.mjs:274` | **Not touched by wave-2** (`fit-intents.mjs` absent from `2c997a7`). A fresh-but-exhausted domain still passes this gate |
| C4 | A live source literally emits `remaining`/`exhausted` per billing domain | BLOCKED | `scripts/quota.mjs:69` (`allowanceFor`) / `:111` (`buildQuotaSnapshot`) emit allowances only; `scripts/lib/command-registry.mjs:15` states live quota evidence is `{}`; `fit select` is `readOnly: true` "zero writes" (`command-registry.mjs:78`); live checks (1)-(2) above: no field, 0/4 env present | New `scripts/lib/quota-remaining.mjs` in `2c997a7`: Keeper POST `/api/v1/quota/refresh` + bounded poll `:140`, OpenCode Go `/v1/usage` `:178`, normalizers `:80`, `:112`, merged by `resolveQuotaRemainingEvidence` `:195`; wired into `composeFitSelect` in `command-registry.mjs` (wave-2 lines ~844-856). Absent env still emits nothing, and the Keeper POST needs explicit live authorization |
| C5 | Selector ranking moves the affected per-family primary when exhausted | PARTIAL | Ranking per role exists (`selector.mjs:168` axes, `:452` `quotaPreservation`); but `fit select` writes nothing (`command-registry.mjs:15,78`) and a quota-exhausted pin still wins: only identity/listing reject a pin (`selector.mjs:495-509`, pin-wins notice at `:509`) | Wave-2 adds a composing writer: gated fresh-exhausted + a *selected* replacement + `--role` + `--apply` -> move persisted via `agent-routing` `computeDesiredAssignments` into gentle-pi `models.json` (`command-registry.mjs` wave-2 ~721-810, applyCapable at `:79`). Pin caveat remains: if the selected route is the exhausted pin, wave-2 explicitly does **no** move |
| C6 | `/model-fit-apply` + `ha.json` failover groups move the primary to a route that answers | PARTIAL | HA apply is real/fail-closed (`scripts/lib/runtime-refresh.mjs:126,163,220-235`; extension `extensions/pi-model-fit.ts:923-937`, interactive-only `:931`), but detection is catalog listing only: `scripts/preflight.mjs:112` reachable iff listed, `:116` first reachable selected, `:172` `catalogVisibilityOnly: true` | **Not touched by wave-2**: it writes gentle-pi `models.json`, never `ha.json` group order. A quota-dead but listed HA primary still stays first/selected |
| C7 | `agent-routing` apply propagates a moved primary to every role surface without hand-editing the matrix | PARTIAL | `scripts/agent-routing.mjs:107` (`computeDesiredAssignments`) and `:321-324` (`--apply` writes `models.json` with dated backup) propagate only hand-edited role/alias files; selector output is never an input | Wave-2: selector output *is* the input on the quota path (selected route -> `computeDesiredAssignments`, dated `models.json` backup, pin/active-profile guards reused). Still one surface (gentle-pi `models.json` for agents mapped to the role), still human `--role --apply` |
| C8 | Exhaustion/death detected live per family | PARTIAL | Detector: `scripts/health-probe.mjs:16` dead-pattern, `:124` dead state, `:150` per-family rollup, `:3` "never writes"; but nothing feeds it to gate 8 (`selector.mjs:294-308`, live `runtime-health=unknown` in (3)) | Wave-2 feeds **quota** evidence into the quota gate, not health-probe output into `runtime-health`. Death-by-429/auth detection remains unconnected |
| C9 | Move recorded with reason and date, never silently | PARTIAL | Ephemeral only: stdout rendering (`command-registry.mjs:639-678`), selector documents "no selector-switching history, no churn log" (`selector.mjs:144-152`); HA apply persists no reason field | Wave-2 appends dated JSONL decision records (`quota-move-decisions.jsonl` under the user reports dir) for move/blocked/return-eligible with `why`, gate results, backup path and cooldown fields (wave-2 `command-registry.mjs` ~706-810); `action: "none"` outcomes write no record. Would be MET for the move path once merged |
| C10 | No human edits the matrix by hand; gate fires without a human trigger | BLOCKED | `fit select` writes nothing (`command-registry.mjs:78`); `/model-fit-apply` interactive-only (`extensions/pi-model-fit.ts:931`); no scheduler/timer composes detector -> selector -> writer anywhere in this tree | Wave-2 removes the *hand-edit* (selector picks the replacement) but still requires an explicit human `fit select --apply --role <role>`; `--apply` without `--role` is blocked. No automatic trigger |
| C11 | Moved primary returns when its window recovers, without flapping | BLOCKED | "HYSTERESIS/COOLDOWN: NOT implemented" (`selector.mjs:144-152`); no recovery write-back exists | Wave-2 detects recovery only as a record: `return-eligible` appended to the JSONL, explicitly "no automatic flap" / no `models.json` write (wave-2 `command-registry.mjs:740,774`). Return is noted, never executed |
| C12 | Quota evidence stale-safe (same-operation acquisition only) | MET (library) | `scripts/lib/cache-policy.mjs:179` quota class reusable only when acquired this operation; `selector.mjs:260-267` `quotaFresh` (explicit `reusableForRouting: false` wins); wave-2 reuses the same exported rule for its move gate | Unchanged; wave-2 adds a hermetic stale-evidence test (no move) - reported, not re-run here |

Counts in **this tree** (`cbef7d8`): MET 3 (C1, C2, C12 - all library-level),
PARTIAL 6 (C3, C5, C6, C7, C8, C9), BLOCKED 3 (C4, C10, C11) - identical to
the 2026-12-10 audit, because wave-2 is not in this base. Projected counts
*if* `2c997a7` were merged **and** its env were configured and live-verified
(not done here): MET 4 (C1, C2, C9, C12), PARTIAL 8 (C3, C4, C5, C6, C7, C8,
C10, C11), BLOCKED 0 in code - but C4 stays BLOCKED *live* while the env
pair/indexes are absent, as they are on this host today (check (1)).

### Close-out verdict

**Destination NOT MET** - neither in this tree nor, on current evidence, on
the wave-2 branch. In `cbef7d8` the loop is still open at exactly the joins
the original audit named (no live `remaining` source, no writer consuming
selector output, no persistent record, no trigger, no recovery). Wave-2
`2c997a7` credibly closes the C4/C5/C7/C9 joins *in code* for one surface
(gentle-pi `models.json`) under an explicit human `--apply --role`, with
fresh-evidence gating and a dated JSONL record; it does not close C3
(fit-intents), C6 (HA groups), C8's health leg, C10's automatic trigger,
C11's actual return, or the pin-exhausted case, and it has no live proof
on this host (0/4 adapter env present; its Keeper leg is a POST refresh,
outside this audit's read-only constraint).

### Residual blockers (exact, in dependency order)

1. **Land and prove wave-2 live.** Explicitly merge `2c997a7` (plus research
   commit `0dc5d43`) into `dev`; configure the adapter env
   (`CPA_USAGE_KEEPER_URL` + `CPA_USAGE_KEEPER_TOKEN` +
   `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES`, or `OPENCODE_API_KEY` for the Go
   leg) with explicit authorization for the Keeper POST refresh; then run
   one exhaustion drill proving detector -> selected replacement ->
   `models.json` move -> dated record, plus its hermetic tests in-tree.
   Until then C4 is BLOCKED live and C5/C7/C9 are unproven.
2. **Close the remaining surfaces and trigger.** Feed quota exhaustion into
   (a) the `fit-intents` quota gate (C3), (b) HA group order via
   preflight/`ha.json` instead of catalog listing only (C6), (c) the
   `runtime-health` gate from the health probe (C8); decide pin-vs-quota
   precedence so an exhausted pin moves (C5); and give the composing
   applier a non-hand trigger (scheduler/owner per issue #23) so C10 holds
   without a human remembering `--apply --role` per family.
3. **Execute recovery.** Turn wave-2's record-only `return-eligible` into
   an actual write-back of the restored primary with the hysteresis rule
   named at `selector.mjs:144-152` (>=3 alternations on unchanged evidence),
   and prove move -> recovery -> no-flap end-to-end (C11).

## Appendix: ticket #19 residual code criteria (2026-12-11, wave-3)

Scope: code-completable residuals only, on top of wave-2 (`2c997a7`, now in
base: `lib/quota-remaining.mjs`, the `--apply` move, decision log,
return-eligible record). No live credentialed call, no health probe run, and
no config write outside test temp dirs was performed for this wave. Hermetic
tests are the proof; every live criterion below stays BLOCKED-live while the
adapter env is absent on this host.

### Per-criterion after-state

| # | Criterion | After-state | What changed (owner kept, never forked) |
|---|---|---|---|
| C3 | `fit-intents` quota gate detects exhaustion | MET (code); BLOCKED-live without adapter env | `explainFit` accepts `quotaEvidenceByDomain` + `quotaFreshThisOperation` (direct param, ctx, or provenance-folded). The gate now mirrors selector gate 7 per domain: explicit `exhausted`/`remaining===0` fails even when stale, fresh `remaining>0` passes, stale/opaque/absent never passes. Freshness is NOT forked: `quotaEntryFresh` moved to `cache-policy.mjs` as the single owner, reused by selector gate 7, this gate, and the registry move gate. `fit explain` resolves the same quota-remaining adapters as `fit select` (deps seam in tests). Legacy provenance-only path unchanged when no evidence map is supplied. |
| C5 | Pin vs quota precedence | MET (code); BLOCKED-live without adapter env | Selector: a pin whose gate-7 verdict is explicit exhaustion on FRESH evidence (`quotaEntryFresh`) is rejected with `pinRejected {gate: "quota-policy", reason: "quota-policy: fail - quota-exhausted ..."}` and selection falls through to the eligible ranking (so the applier can move). Stale or unknown quota never rejects a pin (current precedence preserved). Identity/listing rejection unchanged. |
| C6 | HA feed (`ha.json` group ordering from quota) | BLOCKED-live; seam documented, no fork | No clean composition exists today without forking `runtime-refresh`: its input is the preflight artifact (`buildFailoverMatrix` in `preflight.mjs`, catalog order) and `validationError`/`applyMatrixToConfig` only consume that order. Exact seam: add an optional `quotaEvidenceByDomain` parameter to `buildFailoverMatrix` (preflight owner) that demotes entries whose domain is fresh-exhausted before `selected` is picked, fed by `runPreflight` resolving `resolveQuotaRemainingEvidence` same-operation (env-gated adapters). `runtime-refresh.mjs` then needs no change. The Keeper leg is a POST refresh, so it must never run on the session-start path. Not implemented here by design (ticket: document the seam, do not fork). |
| C8 | Runtime-health feed into gate 8 | PARTIAL (seam implemented; probe writes no artifact) | Verified from source: `scripts/health-probe.mjs` prints to stdout only (`--json` included) and writes no artifact file, so no probe run was invented. Selector gate 8 now accepts ctx evidence `runtimeHealthByDomain`/`runtimeHealthByRoute` (dead = fail, alive/healthy = pass unless a row marker failed, absent = unknown, row-marker fallback preserved). `fit select` consumes a health-probe snapshot object via deps seams, or a snapshot file via `PI_MODEL_FIT_HEALTH_SNAPSHOT` (env var NAME only here) / `deps.healthProbeSnapshotPath`, normalizing `{families: {domain: {state}}, routes: [{route, id, state}]}`. Absent/malformed snapshot = no ctx evidence = gate stays unknown. |
| C10 | Apply trigger without `--role` | PARTIAL (hand-edit removed; human `--apply` trigger remains) | `fit select --apply` with no role now evaluates every family's current primary (pin else first matrix row per role, per-role selector run) and moves/returns only explicitly exhausted/restored primaries through the same `persistQuotaMove` owner: same fresh-evidence gate (entry-level same-operation markers required for writes), pin/active-profile guards, dated backup, one decision record per outcome. JSON exposes `quotaMoves[]` (plus `quotaMove` = first move/return for compatibility); any blocked outcome exits 1. `--role` path unchanged. No scheduler exists, so firing still requires an explicit operator `--apply`. |
| C11 | Executed recovery with hysteresis | MET (code); BLOCKED-live without adapter env + prior records | Fresh restored evidence now executes the return through the same apply owner and writes `action: "return"` (record-only `return-eligible` removed). The restored route is taken from the last move record's `from` (after a move, saved routing pins the replacement, so the current primary is the move target, not the original). Guards, all record-derived: (1) never return in the same operation as a move away (families written this operation are tracked across the no-role loop; moves themselves are not family-banned, so every role on an exhausted family moves its own agents); (2) a prior `move` record for role+family must exist (absent records = no return); (3) the last move/return switch must be strictly older than this operation's timestamp; (4) fewer than 3 recorded move/return alternations for the family (the `>=3`-alternation trigger named in `selector.mjs`); (5) an already-returned last switch does not re-return. Blocked returns write nothing and are reported as `action: "none"` with the guard reason. |

### Operator live-activation runbook (no secret values anywhere)

Env var NAMES only (values are provisioned by the operator, never pasted
into this repo, tickets, or logs):

- `CPA_USAGE_KEEPER_URL`, `CPA_USAGE_KEEPER_TOKEN`,
  `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES` — Keeper quota leg (POST refresh +
  poll; explicit authorization required, this changes Keeper state).
- `OPENCODE_API_KEY` — OpenCode Go `/v1/usage` leg for `opencode-go`.
- `PI_MODEL_FIT_HEALTH_SNAPSHOT` — optional path to a health-probe JSON
  snapshot captured by the operator (see C8; the probe spends real
  inference, so capture is an explicit operator act, never automatic here).

Bounded drill (hermetic, runs anywhere, touches only a temp dir):

```sh
node --input-type=module -e '
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
const { COMMANDS, runCommand } = await import("./scripts/lib/command-registry.mjs");
const dir = mkdtempSync(join(tmpdir(), "mf-drill-"));
writeFileSync(join(dir, "models.json"), JSON.stringify({ "gentle-ai-worker": { model: "cliproxyapi/go/deepseek-v4.1-flash" } }));
const rows = [
  { role: "developer", route: "cliproxyapi/go/deepseek-v4.1-flash", effort: "high", domain: "opencode-go", plan: "go", price: "$0.15/$0.60", tps: 100, coding: 50, tb4: "10%", floor: "n/a", flags: "", health: "ok" },
  { role: "developer", route: "openai-codex/gpt-x", effort: "high", domain: "openai-codex", plan: "plus", price: "$0.15/$0.60", tps: 100, coding: 50, tb4: "10%", floor: "n/a", flags: "", health: "ok" },
];
const execImpl = (f, a) => ({ status: 0, stdout: JSON.stringify(String(a[0]).endsWith("quota.mjs") ? { capturedAt: "2026-12-10", domains: {}, roles: [] } : { evidence: "drill", capturedAt: "2026-12-10", rows }) });
const cmd = COMMANDS.find((c) => c.name === "fit select");
await runCommand({ command: cmd, args: [], json: true, apply: true, deps: {
  execImpl, pins: {}, provenance: { reusableForRouting: true, state: "fresh" }, contextWindows: {}, capabilitiesByRoute: {},
  env: {}, configHome: dir, cwd: dir, quotaDecisionRecordsPath: join(dir, "quota-move-decisions.jsonl"), now: Date.parse("2026-12-10T00:00:00.000Z"),
  quotaEvidenceByDomain: { "opencode-go": { remaining: 0, exhausted: true, acquiredInThisOperation: true, source: "drill" }, "openai-codex": { remaining: 75, acquiredInThisOperation: true } },
  writeOut: (t) => process.stdout.write(t), writeErr: () => {},
}});
console.log(readFileSync(join(dir, "quota-move-decisions.jsonl"), "utf8"));
'
```

Expected decision-log line (field order as written; values are the drill's):

```json
{"recordedAt":"2026-12-10T00:00:00.000Z","date":"2026-12-10","action":"move","role":"developer","family":"opencode-go","domain":"opencode-go","from":"cliproxyapi/go/deepseek-v4.1-flash","to":"openai-codex/gpt-x","applyGate":"--apply","writer":"agent-routing computeDesiredAssignments -> gentle-pi models.json","backup":"<tempdir>/models.json.bak-agent-routing-2026-12-10T000000000Z","why":{"detector":"quota-policy fail: quota-exhausted ...","quotaEvidence":{"remaining":0,"exhausted":true,"source":"drill"},"reason":null},"gateResults":[{"gate":"identity","status":"pass"},{"gate":"runtime-listing","status":"pass"},{"gate":"capabilities","status":"pass"},{"gate":"context-output-floors","status":"pass"},{"gate":"billing-domain","status":"pass"},{"gate":"entitlement","status":"pass"},{"gate":"quota-policy","status":"pass"},{"gate":"runtime-health","status":"pass"}],"cooldown":{"movesThisOperation":1,"maxMovesPerFamilyPerOperation":1,"lastMoveAt":null,"lastSwitchAt":null,"alternations":0}}
```

Live honest-unknown smoke (no env configured, exit 0 expected):
`node scripts/model-fit.mjs fit select --role developer --billing subscription`
prints `status=unknown` with `quota-policy=unknown` and
`runtime-health=unknown`. A live move drill additionally requires the
provisioned env names above plus explicit authorization for the Keeper
POST refresh; a C8 drill first captures the snapshot explicitly with
`node scripts/health-probe.mjs --json > <snapshot-path>` (operator-run
only; exit 1 = a dead primary, 2 = unknown) and then points
`PI_MODEL_FIT_HEALTH_SNAPSHOT` at it. Recovery drill: after a move record
exists and fresh evidence flips the family to `remaining > 0`, re-running
the same `--apply` command (any later timestamp) appends an
`action":"return"` line and restores `models.json`; with no prior record,
>=3 recorded alternations, or a same-timestamp last switch it appends
nothing and reports the guard reason.

NOT RUN for this wave: any live Keeper/Go call (no env provisioned, values
never read), `scripts/health-probe.mjs` live (spends real inference),
`/model-fit-apply` session, HA group reorder (C6 seam only, above).

## Appendix: ticket #19 final completion (2026-12-11, wave-4)

Scope: PART A deep research + PART B code-completable residuals (C6, C8,
C10) on top of wave-3. No health probe was run live, no Keeper/Go
credentialed call was made, and no host config was written. Baseline
before this wave: `dev`, 448 tests passing.

### PART A research findings

Keeper (real repo https://github.com/Willxup/cpa-usage-keeper ; local fork
checkout `/root/git/fork/Willxup/cpa-usage-keeper`, cross-checked against
the live scrape of that repo, HEAD `b835dc5`):

- Quota routes (`internal/api/quota.go`, registered on the admin-only
  group in `internal/api/router.go`): `GET /api/v1/quota/history/:auth_index`,
  `POST /api/v1/quota/cache`, `POST /api/v1/quota/refresh`, 
  `GET /api/v1/quota/refresh/:auth_index`, `GET /api/v1/quota/inspection`,
  `GET|PUT /api/v1/quota/auto-refresh/settings`,
  `GET /api/v1/quota/reset-credits/:auth_index`,
  `GET /api/v1/quota/claude-reset-grants/:auth_index`.
- Auth model: quota routes sit in `adminProtected`
  (`roleMiddleware(RoleAdmin)`); the API-key-viewer group serves only
  key-overview/activity/analysis, never quota. Standard sessions are
  cookie-transported (`cpa_usage_keeper_session` cookie,
  `internal/api/auth.go`); the only header transport is the embed session
  (`X-CPA-Usage-Keeper-Embed: cpamc` + `X-CPA-Usage-Keeper-Embed-Session`).
  **Transport caveat for this repo's adapter:** `lib/quota-remaining.mjs`
  sends `Authorization: Bearer <CPA_USAGE_KEEPER_TOKEN>`, which the current
  Keeper does not accept for standard sessions (cookie standard / embed
  header only). Provisioning the env names below is necessary but, until
  the adapter presents a standard session cookie (or an embed session),
  the Keeper leg will still 401. Recorded here; changing the transport is
  a separate credentialed-verification step, not done blind in this wave.
- Any unauthenticated/local-network-trust GET returning quota remaining:
  **none**. `GET /healthz` and (debug builds only) `GET /api/v1/ping` are
  the only public API paths; `/api/v1/version`, `/api/v1/quota/inspection`,
  `/api/v1/quota/history/x`, `/api/v1/quota/refresh/x` all returned 401
  `authentication required` in the bounded live probes below.
- Auth-index discovery endpoint: **none** found. Credential management
  routes are `PATCH /credentials/status` and `DELETE /credentials` only
  (`internal/api/credentials.go`); there is no GET listing auth indexes.
  The operator must supply `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES` explicitly.
- Rate limits: only the login limiter applies to the API surface
  (per-source 5 failed attempts / 1 min window, global 60/min,
  `internal/auth/login_limiter.go`; 4 KiB body + 15 s read deadline on
  unauthenticated login POSTs, `internal/api/request_limits.go`). No
  per-route quota-GET rate limit exists in source; the bounded poll in
  `fetchKeeperQuotaEvidence` (5 s timeout, <=20 polls) is this repo's own.

CLIProxyAPI (https://github.com/router-for-me/CLIProxyAPI ; official docs
https://help.router-for.me/management/api and
https://help.router-for.me/management/apiv8.html ; local checkout
`/root/git/ref/router-for-me/CLIProxyAPI`):

- `/v0/management` is near-deprecation per the docs; Management API v8 is
  the successor. **All** management requests, localhost included, require
  a valid management key (`Authorization: Bearer <key>` or
  `X-Management-Key`); remote use additionally needs
  `remote-management.allow-remote: true`. Five consecutive auth failures
  per client IP trigger a ~30 minute ban. No local-network trust bypass.
- Quota surface in core: passive header signals via
  `GET /v8/management/credentials` (`quota`/`model_quotas`: `observed_at`
  + undocumented signal strings, only for claude/codex/devin providers via
  `ProviderSupportsQuotaObservation`); plugin quota
  `POST /v0/management/quota/fetch` and
  `GET /v0/management/plugins/:id/quota?auth_index=...` /
  `GET /v0/management/quota/providers` are plugin-provided (0 providers
  registered on this host in the 2026-12-08 audit) and the fetch is a
  POST touching upstream. `GET /v0/management/usage-queue` pops records
  (destructive; rejected as a read path previously). No normalized,
  unauthenticated remaining source exists in core.

Bounded live read-only probes this wave (GET only, 3 s timeout, status +
shape only, no credential sent; Keeper endpoint from `scripts/doctor.mjs`
layer `cpa-usage-keeper` = `http://127.0.0.1:8080`):

| Probe | Result |
|---|---|
| Keeper `GET /healthz`, `GET /api/v1/ping` | 200 (status JSON only) |
| Keeper `/api/v1/version`, `/quota/inspection`, `/quota/history/x`, `/quota/refresh/x` | 401 `authentication required` |
| Keeper `GET /credentials` | 404 (no such GET route) |
| Gateway `GET /healthz` (127.0.0.1:8317) | 200 |
| Gateway `GET /v1/models`, `/v0/management/quota/providers`, `/v0/management/credentials`, `/v8/management/credentials` | 401 (missing/invalid key) |

Env presence by NAME only (values never read/printed):
`CPA_USAGE_KEEPER_URL` absent, `CPA_USAGE_KEEPER_TOKEN` absent,
`CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES` absent, `OPENCODE_API_KEY` absent,
`PI_MODEL_FIT_HEALTH_SNAPSHOT` absent, `PI_MODEL_FIT_WEEKLY_QUOTA_MOVE`
absent.

**PART C verdict: live readable source found = N.** No unauthenticated or
already-configured remaining source exists on this host (evidence class:
live-probed 401s + source-verified auth model). No additional adapter leg
was wired and no live selector evaluation against a real source was run.
The operator must add, by NAME only: `CPA_USAGE_KEEPER_URL`,
`CPA_USAGE_KEEPER_TOKEN`, `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES` (Keeper
leg, plus the cookie/embed transport fix noted above), or
`OPENCODE_API_KEY` (OpenCode Go `/v1/usage` leg).

### Per-criterion after-state (this wave)

| # | Criterion | After-state |
|---|---|---|
| C6 | HA feed from quota evidence | MET (code); BLOCKED-live without adapter env. `buildFailoverMatrix` (preflight owner; `runtime-refresh.mjs` consumes its order unchanged via `applyMatrixToConfig`) accepts optional `quotaEvidenceByDomain` + `quotaFreshThisOperation`: entries whose billing domain (mirrored `attributeDomain`, cycle-documented) is explicitly fresh-exhausted stable-partition after all non-exhausted entries, before `selected` is picked; a fresh-exhausted entry is never selected (an all-exhausted group reports `blocked`, fail-closed). Absent/stale/positive evidence is byte-identical to before. Caller gating: `runPreflight` passes evidence only when explicitly supplied; the preflight CLI `--refresh` path resolves the quota-remaining adapters only when an adapter env leg is present by name (never on the cacheOnly session-start path, so the Keeper POST refresh cannot fire at startup). Same-operation guard: a quota-ordered snapshot is stamped `quotaOrdering` and the file cache never reuses it, so ordering cannot be applied later from stale quota evidence. |
| C8 | Health-probe artifact feeds gate 8 | MET (code); probe execution stays opt-in. `health-probe.mjs` gains `--out PATH` (default `healthSnapshotPath()` in `lib/state-paths.mjs`: cache dir `health-snapshot.json`, `PI_MODEL_FIT_HEALTH_SNAPSHOT` override) writing only `{schemaVersion, generatedAt, families:{<family>:{verdict: alive|dead|unknown, detail: counts-only}}}` (0600, atomic-enough single write, parent created); no nonce, route evidence, upstream output, or token usage persists. The selector seam (`deriveRuntimeHealth`) now also accepts the artifact `verdict` shape and enforces freshness from cache-policy: file snapshots are consumed only when `assessFreshness` (live-availability class, 15 min TTL) says reusable at `deps.now`; stale/future/timestamp-less file snapshots yield no ctx evidence (gate 8 falls back to row markers, `unknown` on live rows). Accuracy bound: a family-wide alive verdict is not applied to unprobed routes (alive passes only per-route evidence); a family dead verdict fails the family closed. Deps-injected snapshot objects without `generatedAt` keep the hermetic seam. |
| C10 | Automatic trigger without a human `--apply` per family | MET (code); firing needs the explicit env opt-in. `weekly-refresh` gains a `quota-move` step after `usage` (before `ingest`): env-gated by `PI_MODEL_FIT_WEEKLY_QUOTA_MOVE`; unset = recorded `unknown` no-op line, never a refresh failure; set = spawns the existing owner `node scripts/model-fit.mjs fit select --apply --json` (guarded move + dated decision records) and records move/return/blocked/unknown. Spawn chosen over in-process reuse because weekly steps are subprocess commands and the composing handler is not exported (2-line justification also at the seam in `lib/weekly-refresh-outcome.mjs`). A missing/throwing step function degrades to the same recorded unknown; gate steps and site build are unaffected. |

C3/C5/C9/C11 after-state unchanged from the wave-3 appendix (MET in code,
BLOCKED-live without adapter env). C1/C2/C12 unchanged (MET library).

### Live-activation runbook (final form, no secret values anywhere)

1. Provision env var NAMES in the operator environment (values never pasted
   into this repo, tickets, or logs): `CPA_USAGE_KEEPER_URL`,
   `CPA_USAGE_KEEPER_TOKEN`, `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES`
   (comma-separated; no discovery endpoint exists, take indexes from the
   Keeper dashboard/gateway credential inventory), or `OPENCODE_API_KEY`
   for the Go leg. NOTE the Keeper transport caveat above: current Keeper
   standard sessions are cookie-only, so the Bearer-sending adapter needs
   a session-cookie (or embed-session) transport update, verified against
   the live Keeper, before the Keeper leg can return evidence.
2. Capture a health snapshot when a live check is wanted (spends real
   inference; explicit operator act, never automatic):
   `node scripts/health-probe.mjs --out <path>` (default path per
   `healthSnapshotPath`), then set `PI_MODEL_FIT_HEALTH_SNAPSHOT=<path>`.
   Gate 8 consumes it only within 15 minutes of `generatedAt`.
3. Enable the weekly trigger: `PI_MODEL_FIT_WEEKLY_QUOTA_MOVE=1` in the
   weekly-refresh environment. The quota-move step then runs
   `fit select --apply` after the usage step; moves land only through the
   existing fresh-evidence gate with dated backups and decision records.
4. Verify with the honest-unknown smoke (no env): 
   `node scripts/model-fit.mjs fit select --role developer --billing subscription`
   must print `status=unknown`, `quota-policy=unknown`, `runtime-health=unknown`.
   With env provisioned, one bounded live drill is: run the same command
   with `--apply` during a known exhaustion window and check the dated
   `quota-move-decisions.jsonl` record plus the `models.json` backup.

NOT RUN this wave: `scripts/health-probe.mjs` live (explicitly forbidden;
burns inference), any authenticated Keeper/Go call (no env provisioned;
Keeper refresh is a POST and was not sent), any live HA apply
(`/model-fit-apply` session), and the weekly-refresh end-to-end run.

## Appendix: Keeper embed transport (#19 final code item, follow-up to `4608be5`)

Transport caveat resolved in code: the Keeper leg in
`scripts/lib/quota-remaining.mjs` now, when `CPA_USAGE_KEEPER_EMBED_SESSION`
is present and non-empty, sends `x-cpa-usage-keeper-embed: cpamc` plus
`x-cpa-usage-keeper-embed-session: <value>` INSTEAD OF the
`Authorization: Bearer` header (never both; the embed pair is the only
header transport current Keeper accepts for standard quota routes), and
the embed session satisfies the credential gate in place of the token.
When the env is absent or empty, behavior is byte-identical to before
(Bearer leg, same gating, same URL/body/poll flow). The preflight
`--refresh` keeper-leg gate (`scripts/preflight.mjs`) accepts the embed
session in place of the token likewise. Hermetic tests only
(`scripts/quota-remaining.test.mjs`): embed set carries exactly the two
embed headers with no authorization header and unchanged URL/body/poll;
absent and empty-string embed keep Bearer exactly as before; empty embed
without a token stays absent with zero fetches.

Operator activation (env var NAMES only, values never pasted into this
repo, tickets, or logs): set `CPA_USAGE_KEEPER_URL` +
`CPA_USAGE_KEEPER_EMBED_SESSION` + `CPA_USAGE_KEEPER_QUOTA_AUTH_INDEXES`
(or `OPENCODE_API_KEY` for the OpenCode Go leg), then drill.

Verdict unchanged: **no live source without credentials**. This follow-up
changes the transport only; it provisions no credential and exercised no
live Keeper or gateway source, so the PART C verdict above (live readable
source found = N) stands until the operator provisions the env and a
live drill passes.
