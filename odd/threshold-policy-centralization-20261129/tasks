# Feature: centralize pi-model-fit threshold policy
Branch: feat/orchestrated-task-completion-20261125
Route: implement the missing canonical threshold home from issue #28 and REPORT.md
Commit: pending

## Specs

S1. "Canonical home: `references/threshold-policy.json` is the single machine-readable home for shipped defaults."
S2. "Context floor: `200000` tokens is the recommended floor for roles that read or generate substantial context. `128000` remains the summarizer/companion floor. `272000` is retained only where the local rubric already requires it for research/market roles."
S3. "Output floor: `32768` tokens is the hard recommendation for `developer`, `tests-expert`, `reviewer`, `oracle`, `security` and `verifier`; `64000` is a preference when the exact route exposes it."
S4. "Compaction reserve: Pi core default `reserveTokens=16384` stays the documented baseline; the recommended reserve is `max(maxTokens, 16384)`."
S5. "Report output: a route below a recommended threshold prints `ADVISORY <parameter> <observed> <recommended> <source>`, never `FAIL`."
S6. "Overrides: a user edits the canonical JSON or supplies a local override path to the report command."
S7. "No default value is duplicated in `scripts/*.mjs`, `references/context-budget.md` or `references/rubric.md`."

## Tasks

- T1 (S1-S7): Add the canonical JSON policy and a validated loader with override support. Done: `references/threshold-policy.json`, `scripts/threshold-policy.mjs`, 6 focused tests PASS.
- T2 (S1-S7): Make report, benchmark, role-fit, quota and periodic recommendation consumers read the policy. Done: report, benchmark, opencode-go-fit, quota and recommend-periodic read the canonical values.
- T3 (S1-S7): Update docs to point to the canonical policy instead of repeating numbers. Done: README, SKILL, context-budget and rubric updated.
- T4 (S1-S7): Add focused tests, run the full suite and repository checks. Done: focused 36/36 PASS, full suite 167/167 PASS, package check PASS, diff check PASS.

## Log

L1. User request: "Proseguiamo cn loa viluppo".
L2. Evidence: `REPORT.md:27` marks `references/threshold-policy.json` as `mancante`; issue #28 resolution defines the canonical home and consumer behavior.
L3. Implemented the canonical policy with schema version 1, source references, role thresholds, floor roles and local orchestration policy. `threshold-policy.mjs` validates the schema, resolves `--threshold-policy` and `PI_MODEL_FIT_THRESHOLD_POLICY`, and renders `ADVISORY <parameter> <observed> <recommended> <source>` lines.
L4. Report now reads the policy, prints threshold advisories without turning them into `FAIL`, and includes policy plus advisories in JSON output. Benchmark, role-fit, quota and periodic recommendation derive their thresholds from the same file.
L5. Verification: canonical policy CLI PASS; focused policy/consumer/report tests 36/36 PASS; `npm test` 167/167 PASS; `npm run package:check` PASS; `git diff --check` PASS. No commit was created.
