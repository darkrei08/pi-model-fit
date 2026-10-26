# Agent review operating model integration (2026-10-26)

Scope: integrate article-derived, evidence-backed review and delivery practices into the Engineering Excellence, Pi Herdr Orchestrator, and Pi Extensible Workflows skills, with one local commit per affected repository. Remote delivery was initially deferred and is now authorized by the user's later request, subject to the recorded issue, verification, and target-policy gates.

## Specs

1. **S1**: "Ewegui queste ilteirorindirettive da ihtegarre anche nelle nostre skill di exelelnce enginenrign epiherer orchesttatione oiworkflow analozzando insuggerimenti di qusto articolo https://x.com/addyosmani/status/2114604912520921136?s=46 ed esegui skill learn opportunito e cross repo per nuovi commit"
2. Apply only transferable practices evidenced by the linked post and its source article: continuous verification, fresh-context review, layered checks, separate security review, risk-scaled human approval, bounded review convergence, evidence-first reporting, reversibility/rollback, and incident-derived evaluator improvement.
3. Preserve repository-specific authority boundaries: Engineering Excellence defines reusable principles and gates; Pi Herdr Orchestrator owns cross-repository dispatch, supervision, integration, and reporting; Pi Extensible Workflows owns deterministic workflow/runtime mechanics.
4. Do not invent Anthropic-specific products, CI, merge queues, feature flags, telemetry, approval counts, or provider behavior in local skills. Missing capabilities must be reported as NOT RUN, BLOCKED, or UNVERIFIED.
5. Keep the change documentation-only and minimal. Do not alter runtime code, dependencies, installed packages, credentials, or global live skill copies in place. Remote repository delivery may proceed only through the separately authorized push, PR, and merge workflow.
6. Create local conventional commits in each affected repository after verification. Pushes, PRs, merges, and publication were initially deferred and are now authorized only when the issue, verification, and target-policy gates are satisfied.

## Tasks

- T1 (S1-S2): Analyze the linked X post and primary source article; record applicable directives and caveats. Route: research. Commit: recorded in feature ledger.
- T2 (S1-S3): Add reusable review-operating-model guidance and references to Engineering Excellence. Route: skill documentation. Commit: `5765a25`.
- T3 (S1-S3): Add layered review, risk, supervision, rollback, and evaluator guidance to Pi Herdr Orchestrator. Route: orchestration documentation. Commit: `8820400`.
- T4 (S1-S3): Add deterministic verify/review/security/risk workflow guidance to Pi Extensible Workflows. Route: workflow documentation. Commit: `efd22b1`.
- T5 (S1-S5): Run native docs/check/test gates, inspect scope, create local commits, and record evidence. Route: verification/delivery. Commit: recorded in the final feature-ledger commit.

## Log

L1: "Ewegui queste ilteirorindirettive da ihtegarre anche nelle nostre skill di exelelnce enginenrign epiherer orchesttatione oiworkflow analozzando insuggerimenti di qusto articolo https://x.com/addyosmani/status/2114604912520921136?s=46 ed esegui skill learn opportunito e cross repo per nuovi commit"

2026-10-26: The linked X post was resolved to Anthropic's `How the Claude Code team does code review` article. Transferable guidance: verify before PR, use fresh-context review, layer CI/AI/security/risk-based human approval/merge/release recovery, require evidence, cap review rounds, re-review only changed diffs, derive evaluator cases from incidents/reverts, measure human attention with revert/incident guardrails, and keep ownership/reversibility explicit. Vendor-specific infrastructure remains unverified and is not added as a local assumption.

2026-10-26 implementation: Engineering Excellence commit `5765a25`, Pi Herdr Orchestrator commit `8820400`, and Pi Extensible Workflows commit `efd22b1`. Engineering installer listing, Pi Herdr capability JSON, workflow docs check, workflow layout test, and all diff checks passed. Full workflow tests remain partially blocked by missing eval fixtures and a Chromium trajectory timeout; Pi Herdr strict capability verification remains blocked by missing `@adamjen/pi-vcc` and incompatible compaction ownership. No remote push or PR was performed at that point.

2026-10-26T22:55:27+01:00 requirement correction, verbatim: "Completa la tasca precedente, trova le correzioni e le sovrapposizioni, inizia poi a pubblicare le rispettive pluriquest nei rispettivi reipo che abbiamo modificato e a committare pushare e ammergiare dove necessario e a modificare localmente"

Decision: the user explicitly authorized the necessary local commits, remote pushes, pull-request publication, and merges. Delivery must still stop or remain blocked when repository issue policy, required checks, missing capabilities, or unavailable proof cannot be safely satisfied. Engineering Excellence and pi-extensible-workflows currently have Issues disabled; Pi Herdr initially had stale package test paths, which were restored in `0deb2e5` and verified by merged PR #17; the pi-model-fit delivery branch required scoped issue/PR treatment.

2026-10-26 post-delivery correction: Pi Herdr PR #17 passed Ubuntu, macOS, and Windows required checks and merged as `afac2d1`; the restored package tests pass 13 tests locally. Pi-model-fit PR #16 merged as `43b26c1`. Engineering Excellence branch `docs/agent-review-operating-model` and pi-extensible-workflows branch `feat/shell-evidence-offloading` were pushed, but compliant PR publication remains blocked because Issues are disabled in those repositories. The Pi Herdr strict capability gap (`@adamjen/pi-vcc` missing and incompatible compaction ownership) and the pi-extensible-workflows full-suite failures (missing eval fixtures and Chromium trajectory timeouts) remain explicitly unresolved.
