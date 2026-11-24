# Evidence inventory for improvement scope

Ticket: https://github.com/darkrei08/pi-model-fit/issues/41
Access date: 2026-11-24. No inference probe, credential read, alias change or provider configuration change was performed.

## P0-a: v0.4.0 release does not contain the indexed reference work

`odd/tasks/model-fit-v040-local-install-and-indexes-20261123.md:3` says `Branch: main (release v0.4.0 published)`, and L3/L4 install and record commit `e8448e8`. Git refs and reflog show `main` stayed at `eca1c28`, while `e8448e8` and `0078154` are only on `docs/v040-model-indexes`. GitHub tag `v0.4.0` dereferences to `eca1c28`. Therefore the released tag does not contain `references/parameter-index.*`, `references/provider-index.*`, `references/comparison-table.md` or `scripts/indexes.test.mjs`. Smallest repair: merge the docs branch into `main`, push, then cut `v0.4.1`; do not rewrite the published `v0.4.0` tag.

## P0-b: installed skill output is unversioned and disagrees with repo reports

`/root/.agents/skills/pi-model-fit/reports/2026-11-24.md` exists only in the installed copy; the repository's newest report is `reports/2026-11-22-subscription-fit.md`. The 2026-11-24 generated table says `openai-codex` and `anthropic` are not configured and `google-antigravity` has 0 models, while `reports/2026-11-22-subscription-fit.md` uses those domains as canonical. This is the same class as issue #29. Guard: refuse to emit reports outside a Git worktree and test installed-copy parity.

## P1: pi-model-fit has no `.ai/` memory

`pi-model-fit` has `.engram/` and `odd/`, but no `.ai/CONTEXT.md`, `conventions.md`, `directives.md`, `todo.md` or `decisions/`. `cliproxy-stack`, `cliproxy-store` and `setup-ai` do. `cliproxy-stack/.ai/problems.md` records `aimem init --help` incorrectly running init. This is an ai-memory-kit CLI defect and a pi-model-fit adoption decision.

## P2: gateway memory contradicts live state

- `cliproxy-store/.ai/CONTEXT.md` says codex x1, claude x1, antigravity x4; the live store has codex x1 and antigravity x9, no claude.
- `cliproxy-stack/.ai/CONTEXT.md` still says `eceasy/cli-proxy-api:latest`; `docker-compose.yml` pins `v8.1.2`.
- `cliproxy-stack/.ai/CONTEXT.md` says ports 8317 and 8080 are published on every interface, while `.ai/directives.md` forbids binding published ports to `0.0.0.0`.

These are documentation-only repairs plus one port-binding decision.

## P3: backup design exists but schedule and role are incomplete

`cliproxy-stack/.ai/todo.md` records `restic` missing, `RESTIC_REPOSITORY` and `RESTIC_PASSWORD_FILE` unset, backup DB role absent, no timer, and off-host secret storage unresolved. `.ai/changelog.md` records a measured keeper outage loss of 2 of 6 requests beyond the 60-second queue. Two separate work units are justified: schedule and verify backup, and raise/buffer keeper queue retention.

## P4: OAuth login and GitStore durability hazard

Engram records missing `priority` fields after OAuth regeneration, a race between OAuth login and service watcher, and a corrupted local clone requiring re-clone. mitigations exist as prose and a normalizer. Residual work: turn the isolated-container login procedure into a script that asserts `priority` on resulting auth files.

## P5: setup-ai PowerShell parity findings

`odd/tasks/setup-ai-ui-shell-autonomous-20261030.md:107` records three pending pre-existing `setup-ai.ps1` findings: Windows `-DryRun`, dotenv workflow extensions not linked, stale symlink not repaired.

## P6: cpa-usage-keeper state is unverifiable from this host

No keeper checkout exists under `/root/git`; Engram records upstream PR #677, PostgreSQL fork decision and a promised monthly rebase. `gh pr view 677 -R Willxup/cpa-usage-keeper --json state,mergedAt` is required before calling any keeper improvement ready.

## Deliberately not proposed

Stale PR cleanup is unsupported because GitHub reports zero open PRs. Data-search gate failure belongs to ticket #43. npm publication remains blocked on a manifest/name decision. Control-route entitlement remains UNVERIFIED.
