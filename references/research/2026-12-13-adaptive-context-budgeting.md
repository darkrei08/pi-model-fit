# OI-09 (#255): Adaptive context budgeting under ADR-0013 constraints

Date: 2026-12-13. Map: #261. Baseline: dev `75d9cfb`. Status: proposal only.
No defaults changed, no settings written, live settings application NOT RUN.

Pain Header (verbatim): "Context budgets are static while task shapes vary; eight
GPT drifts are deferred by ADR-0013 and must not be applied automatically."

This document builds only from dev-baseline evidence in this repository. The
eight-layer budget document of sibling ticket #254 exists only on an unmerged
branch and was NOT used or depended on.

## Evidence base (repo-measured / repo-recorded only)

- `references/threshold-policy.json` — the single static derivation policy:
  `defaults.reserveFloor=16384`, `triggerTarget=0.85`, `triggerFloor=0.8`;
  `localOrchestration.maxContextTokens=300000`, `targetTriggerTokens=276000`,
  `minimumTriggerTokens=256000`, `preferredOperationalTokens=256000`,
  `delegationThresholdTokens=150000`, `measure=promptTokens`; per-role
  `context`/`output` floors under `roles`.
- `scripts/context-policy.mjs` `deriveForModel` — current static derivation:
  `protectable = max(0, native - 276000)`;
  `reserve = max(catalog maxOut, 16384, protectable)`;
  `trigger = native - reserve`; `ceiling = min(trigger, 300000)`;
  `preferred = trigger >= 256000`; `delegable = trigger >= 150000`.
  A generation claim at or above the native window is capped locally
  (`maxOut-capped`, provenance `local-operational-cap`), never believed.
- CP-R01 (`.ai/todo.md`, #209, Pi 1.10.0 installed sources): one trigger owner
  (Pi core); pi-vcc 0.13.1 rewrite is deterministic and local;
  `compactPercent`/`compactAtTokens` absent in the installed stack; the 300k
  ceiling is a declaration, not a hard cap (log sample `tokensBefore` max
  325128); then 8 `cliproxyapi/gpt-*` drifts (installed reserve ~16384 vs
  derived 128000, effective trigger ~255.6k vs 144k), apply not done.
- CP-R02/CP-R04 (`scripts/compaction-runtime.test.mjs`, ADR 0008): trigger is
  strict `>` on actual Pi core code; SettingsManager precedence is
  override > global > default; the cliproxyapi 1.5.1 proactive controller
  resolves the reserve WITHOUT the model, so nothing is scheduled at 200k
  despite the desired 144000 trigger (`272000 - 128000`), and it schedules at
  the global-reserve trigger 255616 (`272000 - 16384`). This is a pinned
  DEFECT-REPRO against upstream router-for-me/pi-cliproxyapi-provider#62; the
  desired with-model behaviour is CONTRACT-BLOCKED while the pin holds.
- CP-R05 (`scripts/agent-session-runtime.test.mjs`, ADR 0009): over real Pi
  1.10.0 `AgentSessionRuntime` with synthetic sizes (`tokensBefore 4592 >
  trigger 4000 < window 5000`) compaction fires exactly once, regrowth
  recompacts, resume with compaction pending compacts pre-turn, fork preserves
  the projection, and a model switch recomputes the trigger from the per-model
  reserve (3333 crosses 1300, not 4000). These prove trigger mechanics at
  synthetic scale; they do NOT calibrate production token targets, and no
  production number below is scaled from them.
- CP-R03 (`.ai/todo.md`, #213): on the wire, an explicit generation budget is
  clamped to the remaining room only and can exceed `model.maxTokens`; the
  reserve is a compaction trigger, not a request-generation cap.

No live per-role/per-task prompt-length or generation measurement exists in
this repository. That absence bounds every proposal below.

## ADR-0013 location verdict and constraints restated

Location: **found** at `.ai/decisions/0013-context-policy-drift-preview.md`
("0013 - Context-policy drift (8 GPT routes) previewed; --apply deferred to
operator"). It is **absent from `docs/adr/`**, which on dev holds only
0001/0006/0007/0008 plus the periodic playbook; a `docs/adr/0013` location is
therefore NOT VERIFIED. `.ai/decisions/` is this repository's ADR home
(`.ai/CONTEXT.md`), so the `.ai/decisions/0013` file is the canonical text and
no ADR wording is invented here.

Constraints restated from ADR-0013, ADR-0006 and the CP-R01 todo entry:

1. Drift is not invalid: invalid=0 and positive triggers are not an unsafe
   state and not, by themselves, a reason to apply.
2. Applying is a production settings mutation reserved to an explicit operator
   decision. There is no per-route flag: `--apply` rewrites the whole
   derivation (ADR-0013 options A/B record this).
3. For the 8 GPT routes, applying drops the core trigger ~255.6k -> 144k on
   enabled routes: earlier compaction is a context-quality cost and an
   operator judgment call, not an automatic fix.
4. The benefit is partly nullified upstream while cliproxyapi 1.5.1 resolves
   compaction settings without a model (#62): the proactive path stays at
   ~255616 regardless of per-model overrides.
5. Whether the gateway admits 128k generation on those routes is unverified
   (catalog claim only, no live probe by design).
6. Revisit triggers (ADR-0013): (a) live evidence a route generates >16.4k
   output near the window edge; (b) upstream #62 ships; (c) the operator
   explicitly accepts the 144k trigger.
7. Ownership (ADR-0006): Pi core is the only trigger owner
   (`contextTokens > contextWindow - reserveTokens`), pi-vcc only rewrites,
   this repository is the only writer of
   `settings.compaction.modelOverrides` (locked atomic transaction), pi-ext-roles
   carries no threshold, and Herdr's `config/context-window.json` is read-only
   here. Precedence: runtime state, then this repo's declared policy, then the
   Herdr declaration.

## Proposal table (proposal only — no default changes)

Current static target for every row is the `deriveForModel` derivation above
(target trigger 276000, preferred >= 256000, delegable >= 150000, reserve floor
16384), specialised only by each role's floors in `threshold-policy.json`.

| Role / task family | Current static target | Proposed adaptive target (proposal only) | Measured basis | Confidence |
|---|---|---|---|---|
| Long tool-heavy `floorRoles`: developer, tests-expert, reviewer, oracle, security, verifier (200000/32768) | 276000 target / 256000 preferred / 150000 delegation, reserve floor 16384 | Retain the current derivation aimed at the 276000/256000 band for long sessions; no distinct per-role number proposed | `localOrchestration` policy values; `references/context-budget.md` rule 1 (long tool-heavy sessions use the policy target); CP-R02 strict-`>` trigger and CP-R05 exactly-once mechanics | Policy-derived band; per-role live outcome NOT VERIFIED |
| Other high-reasoning 200000 roles: architect, debugger, sre, release (200000/32768) | Same static derivation | NOT VERIFIED: no repo measurement distinguishes their task shapes, so no adaptive number is invented; retain current derivation | Absence of per-role prompt/output measurement in repo evidence; CP-R05 synthetic sizes do not calibrate | NOT VERIFIED |
| Researcher, market-researcher, marketing-strategist (272000/32768) | Same derivation; e.g. a 272000 window with a 128000 catalog `maxOut` derives reserve 128000 / trigger 144000 | NOT VERIFIED as a role target: the 144000 figure is model-shaped (CP-R02 harness oracle, ADR-0013 GPT routes), not role-measured; retain `deriveForModel` per model | CP-R02/CP-R04 oracle values 144000 vs 255616; ADR-0013 GPT evidence; no role-shaped measurement | Mechanism measured; role calibration NOT VERIFIED |
| Scout (200000/16000, low) | Same derivation, reserve floor 16384 above its 16000 output floor | NOT VERIFIED: no evidence a reserve below 16384, or any distinct trigger, is safe; retain floor | `defaults.reserveFloor`; `references/context-budget.md` rule 2 (reserve below generation budget risks overflow); CP-R03 wire clamp | NOT VERIFIED |
| Summarizer (128000/8000, low) and `compactContextFloor=128000` | Same derivation; trigger < 150000 by construction (window 128000 minus a positive reserve) | NOT VERIFIED distinct reserve; adaptive action proposed is task routing, not reserve widening: at its window it is never `delegable`, so split/route its input instead of raising the trigger | `threshold-policy.json` summarizer floor + `delegationThresholdTokens`; `deriveForModel` `delegable` flag arithmetic | Policy-derived; live outcome NOT VERIFIED |
| Delegation-shaped tasks (any role whose derived trigger < 150000) | `delegable=false`, trigger unchanged | Proposed adaptation: delegate/split the task shape when the derived trigger is below 150000, rather than widening any reserve | `delegationThresholdTokens=150000`, `preferredOperationalTokens=256000`, `minimumTriggerTokens=256000` bands in `deriveForModel` | Policy-derived (bands are declared policy, not live measurement); outcome NOT VERIFIED |
| `cliproxyapi/gpt-*` routes (ADR-0013's 8, model-shaped not role-shaped) | Installed ~16384 reserve / ~255616 effective trigger vs derived 128000 / 144000 | NOT VERIFIED effective: a per-model adaptive reserve cannot take effect on the cliproxyapi proactive path until upstream #62 ships | CP-R02/CP-R04 DEFECT-REPRO (nothing at 200k, schedules at 255616); ADR-0013 revisit triggers (a)/(b)/(c) all open | Defect measured; adaptive effectiveness NOT VERIFIED |

Reading of the table: the only adaptive actions supported by repo evidence are
(a) retaining the declared 276000/256000 band for long tool-heavy sessions and
(b) routing/splitting tasks whose derived trigger falls below the declared
150000 delegation threshold. Every distinct per-role reserve/trigger number is
NOT VERIFIED, because the repository holds no live per-role task-shape
measurement to derive one from. Inventing such numbers from the CP-R05
synthetic harness (4592/4000/5000) would be fabrication.

## Explicit-operator apply gate (unchanged; no silent apply added)

1. Read-only preview first: `node scripts/context-policy.mjs --preview`
   (or `--check`). `--preview` never reaches the apply path, and
   `--preview --apply` together fail with `preview-apply-conflict` before any
   settings read that could write.
2. The operator reviews the previewed per-route reserve changes and decides,
   per ADR-0013 revisit triggers, whether to apply. This ticket adds no
   automatic, scheduled or silent apply path of any kind.
3. Only then may the operator personally run
   `node scripts/context-policy.mjs --apply`. That path is the single locked
   atomic transaction in `applyCompaction`: timestamped backup
   (`settings.json.bak-context-policy-<ts>`), unrelated settings preserved,
   invalid overrides removed field by field, no per-route subset flag.
4. After any operator apply, re-run `--check` and confirm `invalid=0` before
   trusting the new state; until upstream #62 ships, expect the cliproxyapi
   proactive path to ignore per-model reserves regardless (255616).

## Drift preview result (this run, read-only)

Command: `node scripts/context-policy.mjs --preview` (and `--check`), no
`--apply` in any form. Result on this host at run time: exit 0, `check PASS`,
summary `match=4 drift=216 invalid=0 unresolved=0 unknown=0
not-applicable=6` (`changes=216 unchanged=4 invalid=0`).

This differs from ADR-0013's recorded snapshot (`match=212 drift=8
invalid=0 unresolved=5`, 2026-12-13 earlier evidence): the counts describe the
current host inventory/settings state, which has moved since that snapshot.
They were not changed by this ticket (no code, policy or settings were
touched); `invalid=0` still holds, so the checker reports no unsafe active
reserve. Whether each derived reserve is right for its route's live generation
behaviour remains NOT VERIFIED per route (ADR-0013 revisit trigger (a)).
The required hermetic tests pin the preview/compare behaviour:
`node --test scripts/context-policy.test.mjs scripts/config-preview.test.mjs`
— 43 pass, 0 fail (see ticket report for the exact run).

## NOT RUN / NOT VERIFIED

- `context-policy --apply` in any form: NOT RUN. Live settings application: NOT RUN.
- Live provider measurement (generation near the window edge, ADR-0013
  revisit trigger (a)): NOT RUN. All live numbers above are cited repo
  records (CP-R01..CP-R05), not new probes.
- CP-R02/CP-R05 harnesses re-run: NOT RUN in this ticket (cited as recorded
  evidence; acceptance verification is the two test files above).
- Sibling #254 eight-layer budget document: NOT used (unmerged branch only).
- Full test suite, package check, CI: NOT RUN (only the acceptance command).
- Per-role adaptive numbers for architect/debugger/sre/release/scout/
  summarizer/researcher families: NOT VERIFIED (see proposal table).
