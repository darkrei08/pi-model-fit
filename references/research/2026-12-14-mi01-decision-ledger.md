# MI-01 — Operator decisions and canonical parameter audit

Date: 2026-12-14. Map: #272. Ticket: #273 (claimed by darkrei08, frontier).
Scope: read-only audit. No production route, credential, billing, threshold
or publishing change was made. This document is the decision ledger required
by the #272 campaign; MI-12 later updates canonical data files, this ledger
only records what already governs them.

## 1. Source of truth per parameter family

| Family | Owner (single source) | Consumers / copies | Verdict |
|---|---|---|---|
| Role thresholds, defaults, floorRoles | `references/threshold-policy.json` (schemaVersion 1, capturedAt 2026-11-29) | `SKILL.md:58-61`, `rubric.md`, `context-budget.md` (by reference, numbers never copied) | Canonical. Captured 2026-11-29: re-verify at MI-12 before treating as current measurement. |
| Role capability/effort bias | `references/rubric.md` | `SKILL.md:73` scoring step | Advisory policy, not a gate: "cheapest and fastest that clears the bar; raise effort only after a lower one fails in evidence". |
| Compaction formula, reserve, gateway authority | `references/context-budget.md` | runtime (Pi core `shouldCompact`, cliproxyapi provider) | Pi runtime owns trigger/reserve/rewrite; this repo only computes numbers. Gateway catalog is authoritative over upstream claims; `cliproxyapi/*` publishes 16384 maxTokens. |
| Operational ceiling / trigger / delegation | `threshold-policy.json:localOrchestration` (mirror of `pi-herdr-orchestration/config/context-window.json`) | local orchestration policy | Declared local policy, not runtime-enforced by pi-model-fit (see gap G3). |
| Comparison parameters (24 ids) | `references/parameter-index.md` + `.json` | every report cell must cite id + source id + one gate | Canonical registry; `UNKNOWN (reason)` / `not published` / `NOT RUN` required, empty cell = defect (E3). |
| Sources and evidence provenance | `references/source-index.json` (+ `.md`) | refresh loader must reuse `refreshPolicy.fallbackOrder` verbatim (E12, asserted by `scripts/stack-docs.test.mjs`) | Canonical registry; unindexed URL = defect (E2). |
| Providers | `references/provider-index.md` + `.json`; ADR-0001 provider inventory | inventory/catalog commands | Inventory source of truth accepted (docs/adr/0001). |
| Plan allowances / quota evidence | `references/plan-allowances.json` (`domains`, `capturedAt`, `refreshes`) + `references/plan-quota-matrix.md` | quota gate, fit matrix | Evidence only: presence never proves entitlement; dollars are vendor spending allowances, not token quotas. |
| Role → route projection | `references/agent-routing.json` (note: gentle-pi cannot resolve pi-ext-roles aliases; `scripts/agent-routing.mjs` projects the role route) | gentle-pi agents | Projection surface, not a second decision source. |
| Model observations (speed, TTFT) | `references/model-observations.json` | parameter ids 18-19 | `NOT RUN (no bounded probe)` until measured. |
| Prices | vendor pages via `scripts/prices.mjs`; OpenCode catalog is price/limit source | parameter ids 11-15 | Decision 0005 (opencode-price-evidence): Pi overlay is a proposal, catalog wins. |
| Research workflow | `prompts/model-fit-refresh.md`; `references/research-toolchain.md` | refresh sessions | Prompt researches and reports; it does not apply (context-budget.md, Runtime model refresh). |
| Apply surfaces | `scripts/model-fit.mjs:76` (`--apply` only on `routes apply`, `context apply`); `scripts/lib/runtime-refresh.mjs` (preflight snapshot, fail-closed, atomic ha.json persist, rollback) | `/model-fit-apply`, `session_start` hook | Explicit apply boundary preserved (ADR-0013 family). Startup hook applies only fresh cached snapshots, never probes. |

## 2. Verified threshold values (threshold-policy.json)

Defaults: contextFloor 200000, compactContextFloor 128000,
researchContextFloor 272000, outputFloor 32768, preferredOutput 64000,
lightOutputFloor 16384, reserveFloor 16384, triggerTarget 0.85,
triggerFloor 0.8.

Roles (context / output / effort / needsReasoning): scout 200000/16000/low/
false; developer 200000/32768/medium/false; tests-expert, reviewer, oracle,
architect, security, debugger, verifier, sre, release 200000/32768/high/true;
researcher, market-researcher, marketing-strategist 272000/32768/high/true;
summarizer 128000/8000/low/false. floorRoles = developer, tests-expert,
reviewer, oracle, security, verifier.

Local orchestration: maxContextTokens 300000, targetTriggerTokens 276000,
minimumTriggerTokens 256000, preferredOperationalTokens 256000,
delegationThresholdTokens 150000, measure promptTokens, precedence
reserveTokens > compactPercent > compactAtTokens.

Reporting: `thresholdFailure: ADVISORY`. A below-threshold route produces
ADVISORY, never FAIL; entitlement, inference and quota gates stay separate
(rubric.md, SKILL.md:61). These are historical/configured values captured
2026-11-29, verified here as recorded policy — not re-measured as current
runtime behavior and not changed by MI-01.

## 3. Decision ledger (operator decisions, pins, exceptions)

| # | Decision | Date | Original rationale | Source | State | Reconsider when | Authorization |
|---|---|---|---|---|---|---|---|
| D1 | Thresholds are advisory; gates are entitlement/inference/quota | 2026-11-29 policy, rubric restated 2026-10 | Avoid blocking usable routes on soft floors while keeping hard evidence gates independent | threshold-policy.json `reporting`; rubric.md; SKILL.md:61 | Active | Operator changes reporting policy | Operator only |
| D2 | Scout = low effort, no reasoning, 16000 output | 2026-11-29 | Fast tool use / directory mapping; cost+speed bias | threshold-policy.json roles.scout; rubric.md scout row | Active | Task-matched evidence that low fails scout tasks | Operator only; directly contradicts any scout:high proposal (MI-10 must audit it, not apply it) |
| D3 | Research roles target 272000 context, high effort | 2026-11-29 | Long-context ingestion + citation discipline | threshold-policy.json; rubric.md researcher row | Active | Source-conflict evidence at higher/lower tier | Operator only |
| D4 | Reserve floor 16384; reserve >= max(maxTokens, floor) | 2026-11-29 | Prevent overflow on large generations; Pi default reserve | context-budget.md; threshold-policy defaults | Active | Runtime reserve semantics change | Operator only |
| D5 | Operational ceiling 300000, trigger target 276000, preferred 256000, delegation 150000 | local policy mirror | Keep sessions compactable before hard limits | threshold-policy.localOrchestration; pi-herdr-orchestration config | Active as declared policy | Orchestration config changes upstream | Operator only |
D6 | Generation budgets NOT ENFORCEABLE (all 7 roles in scope) | 2026-12-13 | No harness passes a role output budget to the runtime; request path uses registered maxTokens clamped to room | references/research/2026-12-13-generation-budgets.md:12,130 | Active finding | A harness actually wires budget → request (proven by probe/log) | No change without new runtime evidence |
| D7 | Adaptive context budgeting is proposal-only; `context-policy --apply` NOT RUN | 2026-12-13 | compactPercent/compactAtTokens absent in installed stack; --apply rewrites whole policy, no per-route flag | references/research/2026-12-13-adaptive-context-budgeting.md:3,30,72; .ai/decisions/0013 | Active | Installed runtime honors the knobs (verified) | Explicit operator --apply only |
| D8 | OpenCode catalog is price/limit source; Pi overlay is a proposal | accepted (0005) | Avoid stale overlay numbers driving fit | .ai/decisions/0005-opencode-price-evidence.md; docs/adr/0001 | Active | Catalog provenance changes | Operator only |
| D9 | `.ai/` markdown is authoritative memory; `.engram/` is derived cache; manifest pins `engram_name: pi-model-fit` | 2026-12-10 bootstrap | Worktree basename breaks Engram project derivation | .ai/manifest.yml; AGENTS.md (repo) | Active | Manifest schema changes | Operator only |
| D10 | npm provenance via trusted publishing; no NPM_TOKEN; explicit --provenance staged contract | 2026-12-13 (#269) | OIDC trusted publishing + SLSA provenance, tag == version | .ai/decisions/0014 (superseded pin) → 0015 | Active (0015 supersedes 0014 pin only) | Release contract changes | Maintainers own release (CONTRIBUTING) |
| D11 | Refresh prompt pins: `opencode-go/deepseek-v4.1-flash` high-frequency, `opencode-go/deepseek-v4-pro` deep/contested, free routes explicit fallbacks; rollback = lower effort first, then previous pin only with task-matched or multi-source evidence | 2026-12-08 refresh prompt | Operator OpenCode policy; prevent weak-signal churn | prompts/model-fit-refresh.md:15-16 | Active as refresh guidance | Operator re-pins | Operator only; weak social signal alone never re-pins |
| D12 | Wayfinder implementation contract; tickets are decisions, map is index | 2026-12-10 (#199) | Shared map on tracker, one ticket per session | .ai/decisions/0001-wayfinder-implementation.md | Active | Tracker capability changes | Operator only |
| D13 | Quota-remaining and cache-policy modules stay single modules (split deferred) | 2026-12-12 measurement | D2 audit: split not justified by measured coupling | .ai/decisions/0011, 0012 | Active (deferred) | New measured coupling evidence | Operator only |
| D14 | Zero-extra-spend is a billing property to prove per domain, not assumed | 2026-12-13 | Prevent silent paid fallback / auto-reload surprises | references/research/2026-12-13-zero-extra-spend-billing.md (82 lines, no auto-apply path found in grep) | Active constraint for MI-04/MI-11 | Per-domain proof changes | Operator only |

Rejected/superseded recorded explicitly: 0014 provenance pin superseded by
0015 (pin only, contract intent preserved); 0006 in .ai/decisions is a
"moved" pointer, canonical text lives in docs/adr/0006. No other superseded
decision was found in titles/status lines; full-text conflicts, if any, are
MI-12's schema pass to surface, not silently resolved here.

## 4. Inconsistencies and enforcement gaps (documented vs actual)

- G1 — Generation budgets unenforceable (D6): role output floors in
  threshold-policy.json are advisory scoring inputs. The runtime sends
  registered maxTokens (cliproxyapi: 16384; opencode-go direct: whole
  window, clamped to room). Any role needing >16384 output on a
  cliproxyapi route (e.g. floorRoles at 32768) is NOT satisfied by the
  wire budget today. MI-07/MI-10 must carry this as a hard eligibility
  fact, not a benchmark preference.
- G2 — compactPercent/compactAtTokens: listed in localOrchestration
  precedence (threshold-policy.json) but absent in the installed stack
  (adaptive-context-budgeting.md:30) and absent from
  scripts/lib/runtime-refresh.mjs (0 grep hits). Declared precedence is
  not runtime support. Do not invent support; the honored knob today is
  reserveTokens via Pi core.
- G3 — Operational ceiling (300000/276000/256000/150000) is declared local
  policy mirrored from pi-herdr-orchestration config; pi-model-fit code
  references it as declaration. Enforcement (compaction trigger) belongs
  to Pi core shouldCompact with reserveTokens; the repo states this
  itself (context-budget.md, Compaction Ownership). Treat ceiling values
  as policy targets, trigger = C - reserveTokens as the compute rule.
- G4 — Weekly chain does call apply under guard: scripts/weekly-refresh.mjs:57
  runs `fit select --apply --json` through quotaMoveStepOutcome with
  dryRun/env gating (comment at :53, "guarded owner... fresh-evidence
  gate"). MI-13 must audit the env conditions; there is no evidence of an
  unguarded silent path in the files read, and none was introduced.
- G5 — Stale installed skill copy: npm-installed pi-model-fit is 0.8.0
  (matches repo); /root/.agents/skills/pi-model-fit is 0.7.1. Reading the
  skill copy for current behavior would understate the CLI. Not upgraded
  (no authorization); recorded for MI-13.
- G6 — threshold-policy.json capturedAt is 2026-11-29. Values above are
  verified as the recorded policy, not as measurements of 2026-12-14
  runtime behavior. Re-capture belongs to MI-12 with source dates.

## 5. CLI syntax verified (read-only, 2026-12-14)

Installed entrypoint /root/.pi/agent/bin/model-fit: --help exit 0
(primary commands: status, refresh, fit, doctor, bench, report latest;
advanced behind `--help advanced`; --apply only on apply commands,
enforced at scripts/model-fit.mjs:76). --version exit 0 prints
`model-fit 0.8.0`. Repo delegates: `status --help` exit 0 (read-only,
in-process over library exports), `fit --help` exit 0 (delegates to
scripts/matrix.mjs, flags/output/exit codes unchanged, read-only).
No quota/pricing/catalog data command was executed in MI-01: those are
MI-06/MI-07 evidence steps and several imply refresh/probe side effects.

## 6. Frontier opened by this resolution

MI-01 was the only unblocked ticket. Closing it unblocks MI-02 (Italy
subscription market inventory, research) and MI-06 (model discovery,
research). Everything else stays blocked per the #272 graph. Research
tickets still require actual external retrieval with dated sources;
research_status at chart time was discovery_unconfigured (donsetch
blocked_by_policy, direct-fetch allowed), and the 2026-12-14 scout
attempt failed on the OpenCode Go monthly limit — recorded on the map,
not retried here. No ticket was resolved without its evidence class.
