# 0001 — Wayfinder implementation contract

- **Status:** Accepted
- **Date:** 2026-11-24
- **Supersedes:** —
- **Superseded-by:** —

## Context

The 2026-11-24 wayfinder map split one request across several workflows. Three of its items were contracts rather than code: where repository memory lives, who owns which domain, and which route change was allowed. Without them each workflow could pick a different answer and the results would not compose.

The operator made four decisions that this ADR records: domain boundaries, backup approach, memory arbitration, and route implementation. Memory must follow the `ai-memory-kit` contract as CLI plus skill installed as a first-class `setup-ai` module, exposed through `pi-herdr-orchestrator`, with no new Pi extension.

## Decision

**Memory.** `.ai/` is the authoritative, human-readable memory of this repository and is committed. Engram is a cache derived from it: useful for recall, never a source that outranks a file. The contract set is `CONTEXT.md`, `conventions.md`, `directives.md`, `todo.md`, `problems.md`, `changelog.md`, `manifest.yml` and numbered ADRs under `decisions/`. `manifest.yml` pins `engram_name: pi-model-fit` because Engram otherwise derives the name from the checkout directory, which breaks in isolated worktrees. No new dependency and no new Pi extension are introduced by this decision.

**Arbitration.** Git state and runtime probes win over memory; `.ai/` wins over Engram and session recall; an explicit operator decision recorded here wins over an agent's inference. When two agents disagree, the owner of the affected domain decides.

**Domain ownership.** Runtime belongs to the gateway stack; config and auth secrets belong to the store; usage data belongs to the keeper; evidence and decisions belong to this repository. A workflow reads another domain's state and records the finding, it does not write that domain.

**Backup.** Local restic repository under `data/backups`, protected local password, 30-day retention, verified restore drill. The gateway stack owns execution and the password; this repository only records the contract and any drill evidence.

**Route.** Implementing route work was explicitly selected by the operator, so the control roles may move from `cliproxyapi/gemini-3.8-flash-high` to `cliproxyapi/gemini-4-hydrogen-xhigh`. This is the only authorized substitution: DeepSeek routes stay unchanged, and no other alias, role or reviewer slot may be edited without a new recorded authorization. The change itself lands with a backup of the config it modifies.

## Consequences

- A fresh clone carries the ownership, backup and route rules instead of re-deriving them.
- Memory changes are reviewable in a diff and survive environment loss.
- `.ai/` and `SKILL.md` must not contradict each other; a change to operating rules lands in both in the same work unit.
- Still out of scope, per the map: npm publish, live quota experiments, and replacing the existing quota or review maps.
- Unverified state stays visible: an unpopulated Engram cache and an unrun restore drill are `unproven`, not done.
