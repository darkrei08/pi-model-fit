# SkillOpt and skill-improver findings

Ticket: https://github.com/darkrei08/pi-model-fit/issues/44
Sources: `/root/.skillopt-sleep/evidence/dryrun-20261021-184240.jsonl`, SkillOpt engine source and docs, `skills/skill-improver`, `pi-model-fit/SKILL.md`, `scripts/skillopt.mjs`, `ai-memory-kit` skill and CLI. Access date: 2026-11-24.

## Core finding

The recorded pi-model-fit SkillOpt mock dry-run carries no skill-quality signal. `backend.py` `MockBackend.reflect` only emits edits for tasks tagged `rule:<key>` present in its closed `RULE_TEXT` table. The pi-model-fit task has `reference_kind: "none"`, `checks: []`, tool tags only, outcome-derived scores `0.0/0.0`, `edits_returned n_edits: 0` for both skill and memory, gate `reject`, and `tokens_used: 0`. Therefore SkillOpt justifies no textual change today.

## Evidence-backed recommendations

1. Stop describing `scripts/skillopt.mjs` as read-only. Upstream dry-run suppresses staging/adoption, not spend, and writes `evidence.jsonl`. Pin `--backend mock` and reject other backends.
2. Parse the real staging report schema (`report.json`, `manifest.json`, `skillopt-sleep-staging` v2) into `references/skillopt-evidence.json` v1 instead of echoing stdout. Add a fixture round-trip test.
3. Report `skillopt: UNAVAILABLE|REJECT|ACCEPT` in the dated report, explicitly labelled pipeline reachability rather than skill quality.
4. Record engine provenance with `git rev-parse HEAD`; upstream Pi support is main-only.
5. Restructure `pi-model-fit/SKILL.md` toward skill-improver order: hard rules and decision gates are not currently first, there is no Output Contract or References section, the description exceeds the 250-character hard limit, and the body is far over the 1000-token target. Add `scripts/skill-contract.test.mjs`.
6. Apply the same contract review to `ai-memory-kit`'s `skills/project-memory/SKILL.md`: folded description, no license/metadata, no Hard Rules, Decision Gates, Output Contract or References.
7. Resolve the `aimem save` versus project-memory routing contradiction: `save` always writes `.ai/changelog.md`, while the skill says routing depends on event type.
8. Give `aimem doctor` an exit-code contract and the `.engram`-without-`.ai` check. pi-model-fit is the live failing case: Engram memories exist without `.ai/`.
9. Add behavioural tests to ai-memory-kit; its `test` script currently only runs `sh -n` and `node --check`.

## Speculative, not justified

Auto-adopt, SkillOpt-driven effort or role tuning, recall_k and dream rollouts, gate_no_regression and gate_edit_ablation for these runs (`n_val=1`, `test_fraction=0.0`), engram-chunks context injection, sha256 drift checks and `assets/` migration.

## Caveats

`replay: mock` is a prompt-replay label, not the backend. `no staged edits` is vacuous under dry-run. `night: 4` is a global counter. The schema reports `schema:1` while evidence reports `version:2`. Exact SKILL.md token counts were not measured; the proposed tests are the measurement. GitHub state was read through public raw URLs because the research session had no `gh`.
