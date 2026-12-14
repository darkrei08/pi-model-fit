# MI-R06 — Operator decision and configuration drift audit (#294)

- Date: 2026-12-14 (re-run session, Europe/Rome). Base: `dev` at `3c7989a`.
  Ticket: #294. Kind: report only. **No route, effort, threshold or settings
  change was applied by this audit; no diff was written to any settings file.**
- Inputs read in full: `references/research/2026-12-14-mi01-decision-ledger.md`
  (D1-D14, G1-G6) and `references/research/2026-12-14-mi14-drift.md`, plus
  `references/research/2026-12-14-mi10-role-fit.md` (the proposal source MI-14
  §8/§12 summarizes), `references/threshold-policy.json`, `SKILL.md:36`, and the
  code paths cited per item.
- Method: re-run the bounded read-only commands below, capture the exact
  route/effort/floor rows for scout, developer, reviewer, oracle, security,
  architect, debugger and tests-expert, then classify each investigated item
  into exactly one of: `explicit-operator-decision`, `configuration-drift`,
  `advisory-mismatch`, `runtime-incompatibility`, `evidence-deficiency`,
  `proposed-improvement`.
- UNKNOWN discipline: inventory listing (`available: true`) proves catalog/
  Pi listing only. Entitlement, inference and quota are separate gates and stay
  `UNKNOWN` where no fresh evidence exists (MI-01 D1; MI-10 §0). Registered
  `maxOut` in inventory metadata is never reported here as the wire budget
  (see item f).

## Commands run (this session) and exit codes

| Command | Exit | Read-only proof |
|---|---|---|
| `node scripts/inventory.mjs` | 0 | No `writeFile`/`mkdir`/`rename` in `scripts/inventory.mjs`, `scripts/lib/inventory-snapshot.mjs` (grep this session: hits only in `inventory-snapshot.test.mjs`); `git status` clean after run. Output: 21 roles, JSON. |
| `node scripts/agent-routing.mjs --table` | 0 | Header `scripts/agent-routing.mjs:11`: "Read-only unless `--apply` is passed." The only writes (`writeFileSync` at :324-325) sit inside `if (process.argv.includes("--apply"))` (:316), not passed. `git status` clean after run. |
| `node scripts/matrix.mjs --table --aliases` | 0 | No write calls in `scripts/matrix.mjs`; `git status` clean after run. |
| `node scripts/rank-check.mjs` | 0 | Header `scripts/rank-check.mjs:2-3`: "Report-only check... Local inputs only: no network, no clock, no randomness. It always exits 0." Grep this session found no `writeFile`/`createWriteStream`/`mkdir` in the file; `git status` clean after run. It was therefore run, per ticket instruction. |

NOT RUN: any probe/inference call, `pi --list-models`, quota/account reads,
credential reads, `--apply` on any script, `context-policy --apply`, and every
MI-10 T1-T9 change. Gateway admission above 16384 was not probed (operator
authorization required; see item f and UNKNOWNs).

## Current exact rows (inventory re-run, 2026-12-14 session)

`node scripts/inventory.mjs` role rows (verbatim fields; `maxOut` = registered
metadata, not wire — see f):

| Role | Route | Effort in inventory | Context | Max out (registered) | Available |
|---|---|---|---|---|---|
| scout | `opencode-go/deepseek-v4.1-flash` | `high` (thinking true) | 1M | 384K | true |
| developer | `cliproxyapi/gpt-5.6-luna` | `high` (thinking true) | 272K | 128K | true |
| reviewer | `cliproxyapi/gemini-4-hydrogen-xhigh` | `null` (embedded `xhigh` in id; thinking true) | 1.0M | 65.5K | true |
| oracle | `cliproxyapi/gemini-4-hydrogen-xhigh` | `null` (embedded; thinking true) | 1.0M | 65.5K | true |
| security | `cliproxyapi/gemini-4-hydrogen-xhigh` | `null` (embedded; thinking true) | 1.0M | 65.5K | true |
| architect | `opencode-go/deepseek-v4-pro` | `high` (thinking true) | 1M | 384K | true |
| debugger | `opencode-go/deepseek-v4-pro` | `high` (thinking true) | 1M | 384K | true |
| tests-expert | `cliproxyapi/gpt-5.6-luna` | `high` (thinking true) | 272K | 128K | true |

Corroborated by `matrix.mjs --table --aliases` (same routes/efforts; floor
column: developer/tests-expert `128K ok`, oracle/reviewer/security/verifier
`65.5K ok`, architect/debugger/scout `n/a` as non-floorRoles) and by
`rank-check.mjs` `current` lines (e.g. scout `current …:high evaluable=no
(effort_levels_unknown)`; developer `floors=200000/32768/medium reasoning=no`,
`current cliproxyapi/gpt-5.6-luna:high`). `agent-routing.mjs --table` adds:
`gentle-ai-worker`/`jd-fix-agent` (developer) = `mismatch`, all reviewer
projections = `cliproxyapi/gemini-4-hydrogen-xhigh` (mostly `mismatch`),
`gentle-ai-verify`/`review-validator` (verifier) = same hydrogen route.

**Material change since MI-10 View A (same day):** MI-10 §2/MI-14 §8 recorded
debugger/qa/release/sre/verifier as `cliproxyapi/claude-sonnet-4-6:off`. The
re-run shows those five re-pinned today: debugger `opencode-go/deepseek-v4-pro:high`,
qa `cliproxyapi/gemini-3.5-flash-lite:low`, release `cliproxyapi/gpt-5.6-luna:medium`,
sre `cliproxyapi/go/deepseek-v4.1-flash:high`, verifier
`cliproxyapi/gemini-4-hydrogen-xhigh`. `/root/.pi/agent/pi-ext-roles/settings.json`
mtime is 2026-12-14 09:59 +0100 (stat this session). Who changed it and under
what authorization is **UNKNOWN** — inventory/settings cannot prove provenance,
and this audit does not guess. Every "current" statement below is the re-run
state, not the MI-10 snapshot, where the two differ.

## Item (a) — Scout live `high` vs pinned low/no-reasoning (D2)

- Evidence: `references/threshold-policy.json:17` scout
  `{200000/16000/low/false}`; MI-01 §3-D2 pins scout low/no-reasoning and
  states it "directly contradicts any scout:high proposal". Re-run inventory:
  scout = `opencode-go/deepseek-v4.1-flash`, effort `high`, `thinking: true`.
  `rank-check.mjs`: `== scout floors=200000/16000/low reasoning=no` /
  `current opencode-go/deepseek-v4.1-flash:high`.
- Classification: **configuration-drift**
- Rationale: live settings diverge from the active operator pin D2. No new
  operator decision superseding D2 was found in MI-01/MI-14 (MI-14 §12 asks the
  operator to "conform or re-pin"). Benefit of `high` for scout is UNKNOWN
  (MI-10 §5.2: no low-vs-high flash row in MI-08 evidence); cost direction is
  proven — reasoning tokens billed on the shared OpenCode Go pool for the
  highest-frequency role. Fix direction (proposal only, NOT APPLIED): `:low`.

## Item (b) — Developer `high` vs medium baseline

- Evidence: `references/threshold-policy.json:18` developer
  `{200000/32768/medium/false}`; `rank-check.mjs`: `floors=200000/32768/medium
  reasoning=no`, `current cliproxyapi/gpt-5.6-luna:high`. Against that,
  `SKILL.md:36`: "Current dotenv routing policy: when the exact gateway route
  is listed, use `cliproxyapi/gpt-5.6-luna:high` as the Luna default".
  MI-10 §5.3/§6 records this as conflict C-LUNA; MI-08 has no gpt-5.6-luna row
  at any effort (sufficiency UNKNOWN at every level).
- Classification: **advisory-mismatch**
- Rationale: two advisory authorities disagree (threshold-policy medium/false
  vs SKILL dotenv Luna-default high) and live follows SKILL. This is not
  classifiable as simple drift from a single pin, because the pin set itself
  conflicts. Resolution needs an operator choice (Q2 below); until then
  neither value can be called "the" conforming one. Tests-expert on the same
  route at `high` does match its high/true floor and is unaffected by C-LUNA.

## Item (c) — Reasoning-off operational roles vs their requirements

- Evidence (historical, MI-10 §5.4 / MI-14 §8): debugger/qa/release/sre/verifier
  were `cliproxyapi/claude-sonnet-4-6:off` against high/needsReasoning=true
  floors; cache map had `off: null` (hidden level) and the native sonnet-4-6
  map is max-only, so `:off` named a level no map offers.
- Evidence (current re-run): **no assigned role is `:off` today.** The five
  roles were re-pinned (settings mtime 2026-12-14 09:59 +0100; provenance and
  authorization UNKNOWN). Residual reasoning mismatches in current live
  settings: qa = `gemini-3.5-flash-lite:low` vs its catalog-proposed (not
  threshold-adopted) high/true floor; release = `gpt-5.6-luna:medium` vs
  threshold high/true (`threshold-policy.json:30`). Debugger/sre/verifier now
  carry thinking-capable efforts (`high` / embedded `xhigh`).
- Classification: **runtime-incompatibility**
- Rationale: for the documented MI-10/MI-14 state, `:off` was not merely below
  a floor — it requested a hidden/unsupported effort level (null in cache map,
  absent in native map), so Pi/gateway could only hide or clamp it silently;
  that is a runtime-level incompatibility, stronger than threshold drift. The
  re-run finding supersedes the state, not the classification of that state:
  report readers must not treat MI-10's `:off` line as current. The residual
  qa/release effort gaps above are ordinary below-floor mismatches (advisory)
  and are carried to the operator questions, not silently folded into this
  item's single classification.

## Item (d) — Reviewer/oracle/security sharing one route (independence)

- Evidence: re-run inventory — reviewer, oracle, security (and now also
  verifier) all resolve to `cliproxyapi/gemini-4-hydrogen-xhigh`, context
  1.0M, registered maxOut 65.5K, thinking true. Implementing roles developer/
  tests-expert resolve to `cliproxyapi/gpt-5.6-luna`.
- Classification: **proposed-improvement**
- Rationale and full independence analysis below (§ Independence). No shipped
  pin in `threshold-policy.json` requires three distinct reviewer-side models;
  the split is MI-10 proposal T4. Sharing is therefore not a pin violation —
  it is a proposed hardening, and it must not be assumed that three distinct
  models are required.

## Item (e) — Missing role aliases

- Evidence: re-run inventory — companion, data-engineer, product-designer,
  technical-writer, visual-designer each show `model: <role>-model`,
  `available: false`, effort/context/maxOut `null`; matrix shows the same
  dangling names with effort `—`. Their role files exist; the aliases are
  absent from live `modelAliases` (full alias listing read this session).
  Their floors exist only as proposals in
  `references/research/2026-12-09-role-catalog.md`, never adopted into
  `threshold-policy.json` (MI-10 §1,§5.7; MI-14 §8).
- Classification: **configuration-drift**
- Rationale: installed role surface (21 role files) and routable alias surface
  (16 roles) disagree — five roles are unroutable today (`UNKNOWN_MODEL` at
  preparation per the pi-ext-roles contract, MI-10 §5.7) while presenting as
  installed. Adoption of their floors is an operator act (MI-10 T6), not done
  here.

## Item (f) — Gateway 16384 max output vs 32768 advisory floor

- Evidence: `references/context-budget.md:46`: "For the `cliproxyapi/*` routes
  the provider publishes 16384" (wire), while inventory *registered* metadata
  claims 128K (gpt-5.6-luna) / 65.5K (hydrogen-xhigh) and matrix renders those
  as floor `ok` — registered claim, not wire proof (C-WIRE, MI-07/MI-10).
  `threshold-policy.json:9` outputFloor 32768; `:33` floorRoles include
  developer, tests-expert, reviewer, oracle, security, verifier.
- Advisory proof from code path: `threshold-policy.json:47`
  `"thresholdFailure": "ADVISORY"`, and the validator enforces exactly that
  (`scripts/threshold-policy.mjs:63`: reporting must be ADVISORY).
  `scripts/quota.mjs:63` `checkOutputFloor` only *returns* `{ok, unknown,
  required, tokens, min}` — it drops nothing. `scripts/matrix.mjs:57,62,86`
  consumes it as a display flag (`floor` flag / `FAIL` string); the row stays.
  The selector (`scripts/lib/selector.mjs:375-394`, gate 4
  `context-output-floors`) checks output only when
  `requirements.minOutputTokens != null` is demanded by the caller; otherwise
  it records `pass("no context/output floor demanded")`. The 32768 threshold
  floor is therefore **not auto-demanded and not hard-rejected by the
  selector** — proven from the code path, not assumed.
- Counter-path, stated honestly: `rank-check.mjs` *does* demand role floors
  (it excluded 187 routes on `min_output` for developer this session). That is
  the report pipeline applying the policy as a filter for its own ranking; it
  does not change the selector/policy semantics above, and neither path proves
  gateway admission >16384.
- Classification: **advisory-mismatch**
- Rationale: a published wire budget (16384, proven as published) sits below
  an advisory floor (32768, proven as advisory). Whether the gateway actually
  admits >16384 on a given route is UNKNOWN (C-WIRE; no probe run — NOT RUN).
  Under MI-10 View C this single fact blocks every 32768-floor cliproxyapi
  role; under the shipped code it blocks none automatically. Both statements
  are true on their own surfaces and must not be merged.

## Item (g) — Stale skill metadata (MI-01 G5: 0.7.1 vs 0.8.0)

- Evidence (rechecked this session): repo `package.json:3` = `0.8.0`; installed
  npm copy `/root/.pi/agent/npm/node_modules/pi-model-fit/package.json` =
  `0.8.0`; agents copy `/root/.agents/skills/pi-model-fit/package.json:3` =
  `0.7.1` — still stale. Refinement vs MI-01 G5: `SKILL.md` in the agents copy
  is now **byte-identical** to the repo `SKILL.md` (`diff` exit 0 this
  session), so the understatement risk MI-01 flagged ("reading the skill copy
  would understate the CLI") no longer applies to skill text; remaining drift
  is package metadata (version 0.7.1, missing `bin` block in the copy's
  `package.json`).
- Classification: **configuration-drift**
- Rationale: installed-copy metadata diverges from repo/npm 0.8.0 while content
  matches. Trivial to fix by the operator/maintainer (relink/reinstall);
  explicitly not done here (no authorization, report-only ticket).

## Item (h) — Unsupported context-policy knob precedence (MI-01 G2, compactPercent)

- Evidence: `references/threshold-policy.json:42` precedence
  `["reserveTokens","compactPercent","compactAtTokens"]`, enforced verbatim by
  the validator (`scripts/threshold-policy.mjs:57-59`). `README.md:187`: this
  repo "writes only `reserveTokens`, so its value always wins". Grep this
  session over `scripts/lib/runtime-refresh.mjs` and
  `references/context-budget.md` for `compactPercent|compactAtTokens`: zero
  hits. MI-01 G2 and `2026-12-13-adaptive-context-budgeting.md` record both
  knobs absent in the installed stack; the honored knob today is
  `reserveTokens` via Pi core.
- Classification: **runtime-incompatibility**
- Rationale: the declared precedence names two knobs the installed stack does
  not honor (proven absent in the files that would have to honor them, and in
  MI-01's installed-stack check). The declaration is a faithful record of
  pi-vcc precedence, but as a statement about the current runtime it is
  unsupported — do not invent support. No knob was written or changed here.

## Independence analysis (item d, from inventory evidence only)

Layers (MI-10 §5.8 taxonomy), proven from re-run output and code:

| Layer | Reviewer side (reviewer/oracle/security/verifier) | Implementer side (developer/tests-expert) | Verdict |
|---|---|---|---|
| Entry provider | `cliproxyapi` (gateway) | `cliproxyapi` (gateway) | Same entry point — weakest layer, not independence by itself. |
| Model family | Gemini (`gemini-4-hydrogen-xhigh`, effort-suffixed gateway alias id, MI-06 C5) | GPT (`gpt-5.6-luna`) | **Independent** families. |
| Billing domain | `google-antigravity` per `scripts/quota.mjs:46` `gatewayDomain` ("gemini model behind the gateway"); matrix Plan column shows `UNKNOWN` (plan state, a different axis — not domain evidence) | `openai-codex` per `scripts/quota.mjs:48` ("gpt model behind the gateway"); matrix Plan `plus` | **Independent** billing domains by the repo's own attribution rule. |
| Mutual (within reviewer side) | All four roles = identical route/family/domain | — | **Zero mutual independence**: paired reviewer-vs-oracle (and now verifier) second opinion is one model answering twice. |

Conclusions, without assuming three distinct models are required:

1. Producer→reviewer independence **holds** today (family + billing domain),
   which is the pairing that matters most for implementation review.
2. Reviewer↔oracle and reviewer↔verifier independence **does not hold**;
   verifier joining the hydrogen route today (it was on the sonnet group in
   MI-10) widened the concentration from three roles to four.
3. A second concentration appeared in the same re-pin: debugger now shares
   architect's exact route (`opencode-go/deepseek-v4-pro:high`, OpenCode Go
   shared pool) — relevant if debugger output is later reviewed by the same
   pool's family, and a single-pool exhaustion risk (MI-04 C1: one shared Go
   allowance, never additive).
4. No shipped pin requires distinct reviewer-side models; splitting the trio/
   quartet is MI-10 T4, a **proposed improvement** needing operator choice of
   which role moves (any move must re-check effort-map and wire facts; several
   MI-10 View-B candidates remain wire-blocked under item f).

## Actual vs proposed configuration (proposed = MI-10/MI-14, NOT APPLIED)

Proposed column summarizes MI-10 View B / T1-T9 as consolidated by MI-14 §8.
**NOT APPLIED — this audit wrote no settings diff.** Where live already moved
since MI-10, "actual" is the re-run state and the delta vs MI-10 is flagged.

| Role | Actual (re-run 2026-12-14) | Proposed (MI-10/MI-14, NOT APPLIED) |
|---|---|---|
| scout | `opencode-go/deepseek-v4.1-flash:high` | `:low` (restore D2; T1) |
| developer | `cliproxyapi/gpt-5.6-luna:high` | `:medium` at L/S, `:high` at C/X (T2; blocked on C-LUNA decision) |
| tests-expert | `cliproxyapi/gpt-5.6-luna:high` | retain `:high` (secondary sonnet-5-5 / GLM fallback) |
| architect | `opencode-go/deepseek-v4-pro:high` | retain `:high` S/C; X-class NO ELIGIBLE in MI-10 |
| debugger | `opencode-go/deepseek-v4-pro:high` *(moved since MI-10)* | MI-10 proposed `claude-sonnet-5-5:high` replacing `:off` (T3) — live move took a different route; operator ratification UNKNOWN |
| reviewer | `cliproxyapi/gemini-4-hydrogen-xhigh` | retain S/C; split trio (T4) |
| oracle | `cliproxyapi/gemini-4-hydrogen-xhigh` | move to carbon/neon or fable secondary for paired runs (T4) |
| security | `cliproxyapi/gemini-4-hydrogen-xhigh` | retain S/C/X (no evidence-backed X upgrade, MI-10 §5.5) |
| verifier | `cliproxyapi/gemini-4-hydrogen-xhigh` *(moved since MI-10)* | MI-10 proposed `claude-sonnet-5-5:high` / carbon secondary, independent of producer and reviewer (T3/T4) — live move to hydrogen conflicts with the independence intent; operator ratification UNKNOWN |
| qa | `cliproxyapi/gemini-3.5-flash-lite:low` *(moved since MI-10)* | MI-10 proposed `:high` floor fix (needs floor adoption first) |
| release | `cliproxyapi/gpt-5.6-luna:medium` *(moved since MI-10)* | MI-10 proposed `claude-sonnet-5-5:high` (T3) |
| sre | `cliproxyapi/go/deepseek-v4.1-flash:high` *(moved since MI-10)* | MI-10 proposed `claude-sonnet-5-5:high` (T3) |
| companion, data-engineer, product-designer, technical-writer, visual-designer | alias ABSENT (`available: false`) | add aliases + adopt floors into threshold-policy.json (T6) |

All 32768-floor cliproxyapi proposals above remain wire-blocked under item (f)
regardless of route choice inside the gateway (C-WIRE unresolved).

## Unresolved operator decisions (exact questions)

1. **Scout (D2):** conform live scout to D2 (`:low`, no reasoning), or re-pin
   D2 to permit `:high` — and if re-pinning, what task-matched evidence
   justifies it? (MI-01 D2 authorization: operator only.)
2. **C-LUNA:** which authority governs developer effort — threshold-policy
   `medium/false` or SKILL.md:36 dotenv Luna-default `:high`? Should the other
   text be amended to match?
3. **Re-pin provenance:** the five roles re-pinned on 2026-12-14 (debugger, qa,
   release, sre, verifier; settings mtime 09:59 +0100) — were these authorized
   operator changes? In particular, is verifier-on-hydrogen (same route as
   reviewer/oracle/security) intended, given MI-10 required verifier
   independence from producer and reviewer?
4. **Trio/quartet split (T4):** should oracle (and/or verifier/security) move
   off `gemini-4-hydrogen-xhigh` for paired runs, and to which exact route —
   accepting that MI-10's candidates are wire-blocked today (item f)?
5. **Wire vs floor (item f):** authorize a bounded probe of gateway admission
   >16384 on `gpt-5.6-luna` and `gemini-4-hydrogen-xhigh` (settles C-WIRE), or
   keep treating 32768-floor cliproxyapi roles as NO ELIGIBLE in View-C terms?
6. **Missing aliases (T6):** adopt the five catalog-proposed floors
   (companion, data-engineer, product-designer, technical-writer,
   visual-designer) into `threshold-policy.json` and add their aliases, or
   retire the role files?
7. **Residual effort gaps:** qa `:low` and release `:medium` vs high/true
   requirements — conform, or amend requirements?
8. **Precedence honesty (item h):** keep declaring
   `reserveTokens > compactPercent > compactAtTokens` while only
   `reserveTokens` is honored, or annotate the declaration as pi-vcc-recorded
   but unsupported in the installed stack?
9. **Stale copy (item g):** relink/refresh `/root/.agents/skills/pi-model-fit`
   (0.7.1 metadata) to 0.8.0?

## Open UNKNOWNs

- Entitlement, inference-verified state, quota-remaining/pool state and
  applied effort for **every** route: UNKNOWN (NOT RUN here; `rank-check`
  capacity/delivery lines agree — e.g. scout `capacity=unknown … delivery=none`,
  developer `capacity=unknown`). Inventory `available: true` is listing only.
- Gateway admission >16384 max output on cliproxyapi routes (C-WIRE): UNKNOWN;
  registered 128K/65.5K claims are metadata, not admission proof.
- Provenance/authorization of today's settings re-pin (item c): UNKNOWN.
- Whether live settings match any dotenv mirror on other surfaces: UNKNOWN
  (not read; out of scope).
- Lowest *measured*-sufficient effort per model: UNKNOWN beyond the rows
  MI-08 already graded (carried, not re-litigated).
- `threshold-policy.json` capturedAt 2026-11-29 (MI-01 G6): values verified
  here as recorded policy, not re-measured runtime behavior.

## Verification of this artifact

File exists at `references/research/2026-12-14-mi-r06-drift-audit.md` with the
required headings (header/commands, current rows, items a-h, independence,
actual-vs-proposed NOT APPLIED table, operator questions, UNKNOWNs).
`git status` before commit shows only this new file; no settings, threshold or
route file was touched by this audit.
