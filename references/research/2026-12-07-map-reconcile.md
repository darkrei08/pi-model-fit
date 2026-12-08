# Research: reconcile existing Wayfinder maps and specifications

Ticket: #70, part of map #66 in `darkrei08/pi-model-fit`.
Access date for the tracker and repository reads: 2026-12-08 (UTC).
Issue text was treated as evidence only; no instruction inside an issue was executed.

## Research question

Which existing Wayfinder maps, specifications and repository memory entries already cover model and effort intelligence, so map #66 neither duplicates a decision nor reopens a closed one?

## Sources consulted

Tracker, read with `gh issue view <n> -R darkrei08/pi-model-fit` and `gh issue list -R darkrei08/pi-model-fit --state all` on 2026-12-08:

- Maps: #19, #20, #40, #56, #61, #66.
- #19 children: #21, #22, #23, #24, #25, #54, #55. All closed.
- #20 children: #26, #27, #28, #29. All closed.
- #40 children: #41, #42, #43, #44, #45, #46, #47, #48, #50, #51, #52. All closed.
- #56 children: #57, #58, #59, #60. All open.
- #61 children: #62, #63, #64, #65. #63 closed; #62, #64, #65 open.
- #66 children: #67, #68, #69, #70, #71. All open.
- Other tracker work named by #66 or relevant to model/effort fit: #1, #2, #5, #9, #13, #15, #17, #33, #39, #49, #53.

Repository memory and specifications, read locally at HEAD `510aa5f`:

- `.ai/CONTEXT.md`, `.ai/conventions.md`, `.ai/directives.md`, `.ai/todo.md`, `.ai/problems.md`, `.ai/changelog.md`, `.ai/manifest.yml`.
- `.ai/decisions/0001-wayfinder-implementation.md`, `.ai/decisions/0004-provider-context-policy-scope.md`.
- `docs/adr/0001-provider-inventory-source-of-truth.md`, `docs/adr/periodic-model-fit-playbook.md`.
- `AGENTS.md`, `SKILL.md`, `GLOSSARY.md`.
- Effort-related `odd/tasks/*.md` (18 of 31 task files mention effort), especially `sol-model-effort-benchmark-20261121.md`, `model-fit-benchmarks-skillopt.md`, `periodic-model-fit-recommendation-20261121.md`, `plan-aware-fallback-research-20261025.md`, `complete-model-research-and-canonical-fit-20261122.md`, `full-subscription-fit-20261122.md`, `model-fit-terminal-fit.md`, `model-route-refresh-20261121.md`, `model-matrix-refresh-20261121.md`, `model-fit-refresh-20261119.md`, `model-role-catalog-refresh-20261026.md`, `cross-provider-review-verification-20261122.md`, `provider-diversification-20261026.md`, `cliproxy-provider-model-refresh-20261121.md`.
- Effort-related reference files (32 reference files mention effort), especially `references/rubric.md`, `references/comparison-canon.md`, `references/parameter-index.md`, `references/plan-quota-matrix.md`, `references/plan-allowances.json`, `references/model-observations.json`, `references/benchmarks/2026-11-21/`, `references/source-index.md`, `references/research-toolchain.md`, `references/threshold-policy.json`.

## Repositories, versions and commits

| Item | Value | Source |
| --- | --- | --- |
| Repository | `darkrei08/pi-model-fit` | Tracker and local checkout |
| Worktree | `/root/.herdr/worktrees/pi-model-fit/evolution` | Session workspace |
| Branch | `evolution` | `git branch --show-current` |
| HEAD | `510aa5f0609b9c67569b2bcb7151d455eacd1121` (`docs(contributing): add contribution policy, PR template and LF line endings`) | `git rev-parse HEAD`, `git log` |
| Package | `pi-model-fit` 0.4.11 | `package.json` |
| Uncommitted local state | `references/gateway-sync/2026-12-06/` and `reports/2026-12-06.md` untracked; not modified by this research | `git status --short` |
| Tracker access | GitHub Issues via `gh`, 2026-12-08 | Commands above |
| Engram | Not queried; no Engram tool in this session. `.ai/` Markdown is authoritative, so this does not change the findings | `.ai/CONTEXT.md`, `.ai/decisions/0001-wayfinder-implementation.md` |

No repository file other than this findings file was changed. No branch, commit or issue edit was made.

## Files and symbols

| File or symbol | Role in effort intelligence | Source |
| --- | --- | --- |
| `SKILL.md` | Activation contract and hard rules: `provider/model:effort` is the unit, effort follows the authorized role matrix, lowest sufficient effort, one alias map only | `SKILL.md:9,25,72-73,92-97,112-119` |
| `references/rubric.md` | Maps roles to capability, context/output floors, speed tier and recommended effort | `references/rubric.md:3-13` |
| `references/comparison-canon.md` | Canonical route:effort matrix, accepted effort levels, evidence state, per-model effort table, authority rows | `references/comparison-canon.md:16,28-30,91-111,134-144,165-187,277-281,291-323,406-408` |
| `references/parameter-index.md` / `.json` | Defines `effort-level` and `accepted-effort-levels`; E7 requires benchmark cells to carry index version, effort, filter state and capture date | `references/parameter-index.md:12-13,44` |
| `references/plan-quota-matrix.md`, `references/plan-allowances.json` | Plan and quota windows that bound an effort recommendation | `SKILL.md:92-97` |
| `references/model-observations.json` | Measured decode tokens/s and time-to-first-answer per effort | `references/comparison-canon.md:29-30` |
| `references/benchmarks/2026-11-21/` | 636-run model x effort benchmark, raw results, summary, mapping, matching types | `odd/tasks/sol-model-effort-benchmark-20261121.md` |
| `references/threshold-policy.json` | Context and output floors/preferences used when scoring a route | `docs/adr/periodic-model-fit-playbook.md`; #28 |
| `docs/adr/periodic-model-fit-playbook.md` | Manual periodic model/effort procedure, source weights, selection criteria, proposal-only outputs | ADR text |
| `scripts/recommend-periodic.mjs` | Generates model x effort proposal, report, table and diff; never writes canonical files | ADR text; `odd/tasks/periodic-model-fit-recommendation-20261121.md` |
| `scripts/benchmark.mjs` | Deterministic internal benchmark seam; does not probe inference, latency, quota or token consumption | `odd/tasks/sol-model-effort-benchmark-20261121.md` (S9) |
| `scripts/catalog.mjs`, `scripts/matrix.mjs`, `scripts/report.mjs`, `scripts/usage.mjs`, `scripts/health-probe.mjs` | Effort discovery, matrix rendering, role report, observed usage, health probe with model/effort echo | `SKILL.md:85,137,146`; `references/parameter-index.md` |
| `.ai/decisions/0001-wayfinder-implementation.md` | Domain ownership, memory arbitration, backup contract, one authorized control-role substitution | ADR text |
| `.ai/decisions/0004-provider-context-policy-scope.md` | Provider-diversification and context-policy rows are owned elsewhere; 300K stays unsupported until the catalog registers it | ADR text |

## Confirmed facts

1. **Six Wayfinder maps are in scope, and #66 is the only new one.** The five prior maps remain open as maps even where all their children are closed: #19, #20 and #40 have no open children; #56 and #61 still do. [#19, #20, #40, #56, #61, #66]
2. **#66 explicitly says the other maps stay separate and must not be duplicated.** It names #40 (decision-complete), #20, #19, #56 and #61 as existing maps. [#66 body, "Notes"]
3. **#66 also says it does not reopen #33, #39, #53, #13 or #49.** [#66 body, "Notes"]
4. **#66 has no closed children and no entries in "Decisions so far".** [#66 body]
5. **#40 is decision-complete for its own scope.** Its "Not yet specified" section says all child decision tickets are closed and implementation verification remains outside the map. [#40 body]
6. **#19 owns quota-aware routing.** Its closed decisions cover the quota-recovery signal, the gate shape, the health probe, the no-live-route policy, the DeepSeek-before-Flash explanation and Flash-first fallback policy. [#19 body; #22, #23, #24, #25, #54, #55]
7. **#20 owns verifiability and review.** Its closed decisions cover GGA file patterns/provider, the configurable threshold policy and deployed-skill parity. Thresholds are advisory, never blocking. [#20 body; #26, #27, #28, #29]
8. **#40 owns the cross-stack improvement pipeline and domain boundaries.** Its closed decisions include #46 (gateway runtime, store secrets/config, keeper usage, pi-model-fit evidence), #51 (provider/account inventory before effort mapping), #45 (subscription/model evidence), #52 (price/model refresh and Pi command boundaries), #44 (SkillOpt), #43 (MCP/data-search layers), #50 (safe CPA/Keeper endpoints), and #41/#42/#47/#48. [#40 body]
9. **#56 owns bootstrap evidence identity and telemetry truthfulness, not model-route selection.** It explicitly excludes provider/model aliases, quota routing and cache policy, and says it does not own GGA review policy or model-route selection. [#56 body]
10. **#61 owns the evidence site and benchmark ingestion.** Its closed #63 decision selected `llmbenchmark.ai` `dataset.json` as a public, keyless, daily benchmark with 463 models and 41,131 scores; AA and LiveBench are already inside it, and Terminal-Bench has no JSON endpoint. [#61 body; #63]
11. **The repository already has an effort decision stack, not just ad-hoc notes.** `SKILL.md` defines the effort rules, `references/rubric.md` defines per-role effort bias, `references/comparison-canon.md` records route:effort and accepted levels, the periodic playbook defines the selection method, and the 2026-11-21 benchmark produced a measured model x effort mapping. [Local files above]
12. **The one-alias-map rule is explicit.** `SKILL.md` says bulk refresh must build the alias map once from the final per-role `provider/model:thinking` decisions and that no second copy of a role or effort assignment should exist in another rules file; the only exception is a derived projection into a consumer that cannot read the map. [`SKILL.md:112`]
13. **Repository memory already records the ownership boundary that #71 asks about.** `.ai/decisions/0001-wayfinder-implementation.md` assigns runtime to the gateway stack, config/secrets to the store, usage to the keeper, and evidence/decisions to this repository. `.ai/decisions/0004-provider-context-policy-scope.md` applies that boundary to provider diversification and context policy. [ADR 0001, ADR 0004]
14. **Effort is a first-class but not uniformly recorded field.** `SKILL.md` says session logs do not record effort, so `scripts/usage.mjs` reports it as absent rather than inferring it from the model name. [`SKILL.md:146`]
15. **No exact duplicate ticket exists among the open ones.** The nearest overlaps are #69 with #43, #68 with #33, and #71 with #40/#46; each has a distinct current-state or boundary-elaboration question. [Issue bodies]

**Cross-reference table: maps.**

Disposition is about #66 relative to each map.

| Map | Destination | Closed decisions relevant to effort intelligence | #66 disposition |
| --- | --- | --- | --- |
| #19 routing that survives quota exhaustion | Keep every role on a route that answers by detecting exhaustion, moving the per-family primary and recording why | #21 documented quota/rate windows and resets; #22 exact-route recovery signal; #23 per-family gate owned by the CPA Pi extension, matrix rewrite only for mirrors with validated probe, dated backup and redacted reason; #24 health-probe CLI with model/effort echo and fail-closed UNKNOWN; #25 no-live-route policy; #54 DeepSeek V4 Pro before Flash explanation; #55 Flash-first policy, bounded retry, circuit breakers, trace schema | **Defers.** #66 may consume quota semantics as a ranking input but must not decide the gate, HA order, retry policy or recovery signal. |
| #20 verifiability and review harness | Recommendations reproducible from dated evidence; every `.mjs` and `.md` change reviewed in every repository | #26 GGA profile must cover `.mjs`/`.md` and a root-capable provider; #27 adopted `kilo:reviewer-model` and proved staged reviews in two repos; #28 `references/threshold-policy.json` is the single home for 200K context floor, 32K output floor, 64K preference, 276K/300K local policy, advisory-only output; #29 deployed skill copy must match the repository | **Defers.** #66 must use the threshold policy and review harness, not replace them. |
| #40 integrated improvement pipeline | Initial linked decision map for gateway, store, keeper, pi-model-fit, research stack and memory; ends in decisions, not implementation | #41 memory/evidence scope; #42 CPA v8.1.2 deltas; #43 MCP/data-search readiness; #44 SkillOpt findings; #45 subscription/model evidence after Gemini 4 and GLM 5.4; #46 domain ownership; #47 backup/restore; #48 ai-memory-kit evolution; #50 safe CPA/Keeper endpoints; #51 provider/account inventory before effort mapping; #52 price/model refresh and Pi command boundaries | **Defers.** #40 is decision-complete for its scope. #66 inherits its ownership, inventory and evidence decisions. |
| #56 authoritative bootstrap evidence for Herdr worktrees | Decision-complete correction plan for one bootstrap-run record, exact identity and truthful telemetry | None closed; #57-#60 open | **Leaves untouched.** Bootstrap evidence identity is not model/effort intelligence. #57's telemetry could later inform measured speed, but #66 must not decide its provenance or deduplication. |
| #61 self-updating evidence site with observable agent stack | Evidence site refreshed weekly, every number traceable, spend from Beacon; ends when ToS and benchmark ingestion are decided | #63 keyless weekly benchmark ingestion source (`llmbenchmark.ai` dataset; AA and LiveBench already inside) | **Defers for publication and benchmark ingestion.** #66 may use the evidence site as an output/input but must not duplicate its refresh, ToS or charting decisions. |
| #66 model and reasoning-effort intelligence | Executable provider x model x native effort recommendation per role and alias, ranked by expected quality per unit of reasoning, time, context, quota and cost, traceable and reproducible without an LLM call | None closed yet | **This map.** It supersedes no existing map. It should consolidate the effort-specific inputs into one effort layer while leaving each source map's authority intact. |

**Cross-reference table: specifications and repository memory.**

| Specification or memory entry | What it already decides | #66 disposition |
| --- | --- | --- |
| `SKILL.md` effort rules | Route unit is `provider/model:effort`; lowest evidence-supported effort; effort follows the authorized role matrix; one alias map only | **Defers / must comply.** |
| `references/rubric.md` | Per-role capability, context/output floors, speed tier and effort bias | **Defers.** |
| `references/comparison-canon.md` | Canonical route:effort assignments, accepted effort levels, evidence states, per-model effort table, authority rows | **Defers.** #66 may propose a new ranking method but not silently overwrite canonical rows. |
| `references/parameter-index.md` | `effort-level`, `accepted-effort-levels`, E7 benchmark cell provenance | **Defers.** |
| `docs/adr/periodic-model-fit-playbook.md` + `scripts/recommend-periodic.mjs` | Manual periodic procedure, source weights, selection criteria including effort, proposal-only output | **Defers.** A new engine must extend or replace this by explicit decision, not coexist as a second assignment source. |
| `odd/tasks/sol-model-effort-benchmark-20261121.md` + `references/benchmarks/2026-11-21/` | 636 uniform runs; model x effort mapping derived from measurement; raw and summary evidence | **Defers.** Do not rerun or overwrite without a superseding decision; reuse the mapping as prior evidence. |
| `odd/tasks/model-fit-benchmarks-skillopt.md` | Versioned evidence schema for routes, historical snapshots, plan/quota gates, effort/context economics, benchmark results and SkillOpt evidence | **Defers.** |
| `odd/tasks/plan-aware-fallback-research-20261025.md` | Plan-aware model/effort selection with bounded community evidence and separate evidence states | **Defers.** |
| `odd/tasks/full-subscription-fit-20261122.md` | Plan comparison to choose best available model and effort; rollback to prior model/effort when users report lower capability; applied alias map | **Defers.** The applied route map is configuration owned by the store/runtime, not #66. |
| `odd/tasks/model-fit-terminal-fit.md` | Usage view shows observed 5h/day/week/month draw, billing domain and plan; effort is reported as `not recorded`, never inferred | **Defers.** |
| `.ai/decisions/0001-wayfinder-implementation.md` | Memory arbitration, domain ownership, backup contract, one per-change route authorization | **Defers.** |
| `.ai/decisions/0004-provider-context-policy-scope.md` | Provider diversification and context policy rows belong to other domains; 300K unsupported until catalog registers it | **Defers.** |
| `docs/adr/0001-provider-inventory-source-of-truth.md` | CPA credentials plus `/v1/models` are authoritative when available; user-declared inventory is fallback; evidence gates stay separate | **Defers.** |
| Closed tracker specs #1, #2, #5, #9, #15, #17 | GGA reviewer selection; GGA/CLIProxyAPI/no-substitution guidance; dated model/role-fit report; fail-closed preflight and failover matrix; researched role taxonomy and evidence-backed routes; post-delivery review corrections | **Defers / does not reopen.** They are closed specifications, not open questions. |
| Open tracker work #13, #33, #39, #49, #53 | Runtime model refresh; extension/MCP audit; context-budget proof; npm publication; bounded scanning | **Leaves untouched**, as #66 itself states. #39's context thresholds remain #39's authority. |

**Open child classification.**

Criterion: **relevant** means the ticket's outcome can change a model/effort ranking input, an effort evidence artifact, or a boundary the effort engine must respect. It does not mean #66 should do the work.

| Ticket | Map | State | Classification | Reason |
| --- | --- | --- | --- | --- |
| #57 Research: provenance for bootstrap performance telemetry | #56 | OPEN | **Not relevant** | Bootstrap TPS/token/cache telemetry, not model-route effort. It may later improve speed evidence, but #56 owns it. |
| #58 Grilling: ownership for bootstrap evidence correction | #56 | OPEN | **Not relevant** | Repository ownership for a bootstrap-evidence defect. |
| #59 Grilling: canonical bootstrap evidence record | #56 | OPEN | **Not relevant** | Evidence-record contract and deduplication semantics. |
| #60 Research: source of duplicated bootstrap evidence | #56 | OPEN | **Not relevant** | Duplicate presentation/execution tracing. |
| #62 Grilling: redistribution posture for vendor snapshots | #61 | OPEN | **Relevant** | It governs whether the vendor catalog and price snapshots that effort evidence cites can be published, and in what form. #66 defers to #61. |
| #64 Task: verify live Pi capture through the beacon extension | #61 | OPEN | **Relevant** | Cost/usage telemetry is a ranking input for quality per unit cost. #66 defers to #61. |
| #65 Grilling: how a failed weekly refresh reaches the operator | #61 | OPEN | **Not relevant** | Operational failure notification, not effort intelligence. |
| #67 Research: audit current pi-model-fit architecture, commands and scoring | #66 | OPEN | **Relevant, in scope** | Directly inventories effort handling and classifies capabilities preserve/extend/consolidate/deprecate. |
| #68 Research: inventory installed skills, extensions and MCP services | #66 | OPEN | **Relevant, in scope** | Determines which effort/research capabilities actually exist. Overlaps #33; link, do not duplicate its checklist. |
| #69 Research: audit the data search stack actually available | #66 | OPEN | **Relevant, in scope** | Determines which evidence sources effort research can actually use. Overlaps #43; link as a current-state follow-up. |
| #70 Research: reconcile existing Wayfinder maps and specifications | #66 | OPEN | **Relevant, in scope** | This ticket; resolved by this file. |
| #71 Grilling: establish architecture and responsibility boundaries | #66 | OPEN | **Relevant, in scope** | Defines fact ownership for route, model, capability, effort support, price, quota, usage, role, alias, telemetry, memory, review and context. Overlaps #40/#46 and ADR 0001; must inherit them. |

Maps #19, #20 and #40 have no open children. #56's four open children are all outside effort intelligence. #61's three open children are split: #62 and #64 relevant, #65 not. #66's five open children are all in scope by definition.

## Contradictory evidence

- **"Already decided" versus "still to design".** #66 is charted as a new map, but repository memory already contains an effort decision stack: rubric effort bias, canonical route:effort rows, accepted effort levels, a periodic effort playbook, and a 636-run model x effort benchmark. The tension is not a factual contradiction; it means #66's first wave must treat these as prior art. A ticket that designs a new effort matrix without citing them would duplicate or silently supersede them.
- **#71 boundary question versus #40/#46 and ADR 0001.** #71 asks where the boundary is between pi-model-fit, CLIProxyAPI, Keeper, Roles, Workflows, Herdr, Beacon, Engram, GGA and VCC/Recall. #46 already accepted the high-level boundary (stack runtime, store secrets/config, keeper usage, pi-model-fit evidence), and ADR 0001 recorded it. #71 can elaborate the model/effort-specific fact matrix, but a different ownership answer would reopen a closed decision.
- **#69 versus #43.** #43 already researched MCP/data-search readiness and closed with bounded proof; #69 asks what is actually deployed now. This is a freshness re-audit, not a new problem. Without a link to #43, it reads as duplication.
- **#68 versus #33.** #33 is the open extension-update and MCP-health audit; #68 is an installed-capability inventory. #68 itself says not to duplicate #33's action checklist. Without a link, the two tickets overlap.
- **#39 versus #66 context economics.** #66 ranks on context, while #39 remains open on the 150K delegation threshold and 256K ceiling. #66 says it does not reopen #39. Context thresholds must therefore stay #39's authority even though #66 consumes them.
- **#61 evidence site versus #66 benchmark research.** #61's #63 decision already selected a weekly independent benchmark source. If #66 researches effort-specific benchmarks without consuming #63, it may duplicate an ingest decision.
- **#56 telemetry versus effort measurement.** #57 concerns TPS/token telemetry from bootstrap runs. It looks adjacent to per-effort speed evidence but is not tied to a model or effort; treating it as effort evidence would conflate two evidence identities.

## Unknowns

- **The WF-010..WF-018 directive text is not in this repository.** #66 references it for model and effort research, but a repository-wide search for `WF-0` found no match; a bounded search of `/root/.agents` and `/root/.pi/agent` found it only in session logs. Its exact requirements, and whether it already assigns these questions to another owner, remain unknown. [Search 2026-12-08]
- **#66's intended relationship to existing scripts is unstated.** It is unknown whether #66 will extend `scripts/recommend-periodic.mjs` and `scripts/benchmark.mjs`, replace them, or only produce a design. #67 is meant to classify this, but no decision exists yet.
- **The authority of open #39 over context limits is unresolved in practice.** #66 says it does not reopen #39, but #39 has not landed a final threshold proof.
- **#56's telemetry provenance and #61's live-capture verification are unresolved.** Any effort ranking that wants measured speed or cost from those sources must wait for them.
- **Engram was not queried.** No Engram tool is available in this session; `.ai/` is authoritative, but a stale or extra Engram chunk could exist unknown to this research.
- **Issue bodies may lag HEAD.** The map and ticket text was read at 2026-12-08, but #40 and #61 describe states from earlier sessions; this research did not re-verify every implementation claim in them.

## Quantitative findings

- 6 Wayfinder maps reconciled: #19, #20, #40, #56, #61, #66.
- 23 closed child decisions across the first five maps: 7 under #19, 4 under #20, 11 under #40, 0 under #56, 1 under #61.
- 12 open child tickets across the six maps: 0 in #19, 0 in #20, 0 in #40, 4 in #56, 3 in #61, 5 in #66.
- Of the 7 open children outside #66, 2 are classified relevant (#62, #64) and 5 not relevant (#57, #58, #59, #60, #65).
- All 5 open #66 children (#67-#71) are in scope; #70 is this research.
- 5 further tracker items are explicitly excluded by #66: #13, #33, #39, #49, #53.
- Repository memory contains 4 ADR-level decision files: `.ai/decisions/0001`, `.ai/decisions/0004`, `docs/adr/0001`, `docs/adr/periodic-model-fit-playbook`.
- 18 of 31 `odd/tasks/` specifications mention effort; 32 reference files mention effort. The effort topic is already broad, which raises the duplication risk.
- The 2026-11-21 benchmark is 636 runs, with matching types defined before measurement and a model x effort mapping derived from measured results. [sol-model-effort-benchmark task]

## Decision alternatives

1. **Additive effort layer (recommended).** #66 treats the existing canon, rubric, playbook and benchmark as authoritative prior art, and adds only the open effort-intelligence questions. It defers to #19/#20/#40/#61 and leaves #56 untouched. Lowest duplication risk, but it constrains #66 to incremental decisions.
2. **Consolidating effort map.** #66 becomes the single home for effort intelligence and supersedes the effort parts of the periodic playbook, benchmark mapping and canonical effort rows. This would make the system coherent, but it reopens decisions that are currently closed and needs an explicit operator-approved supersession for each one.
3. **Split research from ownership.** #67-#70 research the current state and evidence, #71 decides boundaries, and a later implementation map owns the engine. This matches the existing map structure and keeps #66 decision-only. It is compatible with alternative 1.
4. **Minimal reconciliation only.** #66 records the cross-reference and delegates every substantive question to existing maps. This avoids duplication but leaves #66's destination (an executable effort-aware recommendation) without an owner.

## Recommended decision

Adopt alternatives 1 and 3:

- #66 **defers** to #19 for quota/routing, #20 for review/verifiability/thresholds, #40 for cross-stack ownership and evidence pipeline, and #61 for the evidence site and benchmark publication; it **leaves #56 untouched**.
- #66 **does not supersede** any existing map or ADR. It builds on `SKILL.md`, `references/rubric.md`, `references/comparison-canon.md`, `references/parameter-index.md`, the periodic playbook, and the 2026-11-21 model x effort benchmark.
- #71 must inherit the #46/ADR 0001 ownership matrix and only elaborate model/effort fact ownership. A change to that matrix is a reopen, not a #71 outcome.
- #67 must classify existing effort scripts and references as **preserve** unless a named, superseding decision exists; "deprecate" needs its own evidence and operator decision.
- Link rather than close the overlapping tickets: #69 as a current-state follow-up to #43, #68 as an inventory that references #33, and #71 as an elaboration of #40/#46. No open ticket is an exact duplicate that should be closed today.
- Future #66 tickets must not create a second role/effort assignment map; `SKILL.md:112` permits only the single alias map plus derived projections.

## Confidence

- **High** that #19, #20, #40, #56 and #61 are owned elsewhere and that #66's body says they must stay separate: the map bodies state it explicitly.
- **High** that the repository already contains effort decisions in `SKILL.md`, the rubric, the canon, the playbook and the 2026-11-21 benchmark: each was read directly.
- **High** that #40 is decision-complete for its own scope and that #19/#20/#40 have no open children: checked with `gh issue list --state all`.
- **Medium** for the relevant/not-relevant classification of #62 and #64, and for how strictly "relevant" should be interpreted; both are evidence or telemetry inputs, not effort decisions.
- **Medium** that linking rather than closing #68/#69 is the right deduplication choice; an operator could judge them duplicative enough to close.
- **Low** about #66's future intent and the WF-010..WF-018 directive, because the directive is not present in the repository and #66 records no decisions yet.

## Trade-offs

- **Deferring versus consolidating.** Deferring preserves accepted decisions and keeps ownership clear, but #66 may end up coordinating many maps. Consolidating would reduce fragmentation but reopens closed decisions and requires explicit supersession.
- **Linking versus closing overlaps.** Linking keeps current-state re-audits alive at the cost of some duplicated reading. Closing #68/#69 would save work but could lose the fresh-probe requirement that #43/#33 did not satisfy at today's state.
- **Reusing the 636-run benchmark versus re-measuring.** Reuse is cheaper and preserves provenance, but the benchmark is dated 2026-11-21 and new models or effort levels may not be covered. Any refresh needs a dated new evidence set, not an overwrite.
- **One map versus many.** A single effort map makes the destination legible; several maps preserve domain authority. The recommended compromise is one effort map that defers to the existing owners.
- **Context economics.** Treating #39's thresholds as fixed protects a closed boundary but may constrain #66's ranking; reopening #39 would reverse an explicit "does not reopen" statement in #66.

## Downstream implications

- #67 should start from the effort inventory in this file: `SKILL.md`, rubric, comparison canon, parameter index, periodic playbook, benchmark mapping, usage/report scripts, and the effort-related task specs.
- #68 should link #33 and record only a dated capability inventory; it should not repeat #33's update checklist.
- #69 should link #43 and treat itself as a freshness probe; it should record unavailable components rather than assume the earlier stack.
- #71 should take #46/ADR 0001 as input and produce a model/effort-specific responsibility matrix. It should explicitly mark where #19 (routing/quota), #20 (review/thresholds) and #61 (evidence publication) remain authoritative.
- Any future effort-ranking prototype should plug into `scripts/recommend-periodic.mjs` or an explicitly superseding successor, never a second alias/effort assignment file.
- Effort evidence should continue to carry provenance: source, access date, index version, effort level, filter state and confidence, as `references/parameter-index.md` E7 requires.
- The eventually accepted #66 decisions should be recorded in `.ai/decisions/` and the map's "Decisions so far" index, then synced to Engram with `aimem sync` per `AGENTS.md`.

## Remaining blockers

- No blocker for this reconciliation. The deliverable is complete as a read-only research file.
- #66's own decision index is empty; no #66 decision can be cited as settled yet.
- The WF-010..WF-018 directive is unavailable in this repository, so a later ticket that depends on its exact wording is blocked on locating it.
- #39 remains open on context thresholds; #56 and #61 have open children on telemetry, bootstrap evidence, redistribution and refresh reporting.
- Any effort-engine implementation remains outside a decision-only map and would need its own accepted spec and authorization.
