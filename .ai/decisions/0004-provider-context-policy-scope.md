# 0004 — Provider-diversification and context-policy scope

- **Status:** Accepted
- **Date:** 2026-11-25
- **Supersedes:** —
- **Superseded-by:** —

## Context

`odd/tasks/provider-diversification-20261026.md` carried four rows at `Commit: pending` since 2026-10-26. The 2026-11-25 ledger sweep left them open because no superseding commit existed in this repository, and reopened the question the ledger never answered: which domain owes each row. The request behind them asked for four different things — reusable research-tool directives, native-provider fallbacks behind the gateway primaries, a supported-only 300K context target, and a cross-repo verification pass — and only the first was ever this repository's work.

Ownership is already decided by `0001-wayfinder-implementation.md`: runtime belongs to the gateway stack and the Pi runtime, config and auth belong to the store (the `dotenv` checkout). This ADR applies that boundary to the four rows instead of leaving them indefinitely pending here.

Numbering: `main` carries `0001`; `0002` and `0003` are unwritten in this history and are not reused.

## Decision

**T1 — research-tool and provider-diversification directives: delivered here.** `references/research-toolchain.md` and the research directive in `SKILL.md` landed in `43b26c1` and `33bdfca`, both ancestors of `origin/main`. The installed canonical copy under `/root/.agents/skills/` is an external path: it stays out of scope until the operator authorizes that write explicitly.

**T2 — native-provider fallback behind the CLIProxyAPI primaries: dotenv, not this repository.** It is a routing-configuration change, and `0001` gives config to the store domain while this repository never mutates aliases, role models or provider configuration without a recorded per-change authorization. It is BLOCKED on that domain: at dotenv `141b06e`, `pi/agent/models.json` registers only `openrouter` (zero models) and `openai-codex`, and every `ha-failover.example.json` group lists only `cliproxyapi/*` and `opencode-go/*` entries.

**T3/T4 — supported-only 300K context policy and cross-repo verification: the Pi runtime, not this repository.** Anything that triggers, schedules, reserves for or verifies a compaction is executed by the Pi runtime and the `@router-for-me/pi-cliproxyapi-provider` extension, as `references/context-budget.md` already states. The documentable part is done: that reference records the gateway catalog as the authoritative limit and reports the registered 272,000 rather than a 300K claim. No task here raises a runtime context limit, edits runtime metadata or probes another repository's configuration.

## Consequences

- The four rows in the ledger carry a terminal status and this reference instead of an open `Commit: pending`.
- A 300K context target stays unsupported until the exact local route catalog registers at least 300K; 272,000 keeps its registered value and is never relabeled.
- Delivering T2 needs a dotenv work unit with its own authorization; delivering T3/T4 needs a Pi runtime change. Neither is a `pi-model-fit` deliverable, and neither is claimed as done here.
