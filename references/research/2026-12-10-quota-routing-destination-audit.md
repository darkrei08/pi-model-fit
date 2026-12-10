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
