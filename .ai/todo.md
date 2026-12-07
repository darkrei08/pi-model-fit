# TODO & tech debt

> Open work and known debt. `- [ ]` open, `- [x]` done.

## Open

- [x] Populate and commit `.engram/chunks/` with `aimem sync`. Delivered in `6815a5c`: `.engram/manifest.json` and two chunk files are tracked, so a fresh clone rehydrates the cache contract.
- [x] Current release note added in `RELEASE_NOTES.md`; `v0.4.0` tag and GitHub release remain unchanged.
- [x] `RELEASE_NOTES.md` holds the published `v0.4.1` note, not a draft: annotated tag `v0.4.1` (`9fdf29c`) points at `98e9057` and is on `origin`, so the evidence delta is public. `v0.4.0` stays annotated tag `9bc4600` on commit `eca1c28` and was not rewritten.
- [x] Backup restore drill cited (evidence owned by the gateway stack domain): 2026-11-25, `./scripts/backup-local.sh` then `./scripts/restore-drill.sh` in `cliproxy-stack`, exit 0, dump `data/backups/keeper-20261125T080251Z.dump`, restic snapshot `01fa0ff4` tagged `dump:20261125T080251Z` and present in `data/backups/restic-repo`. The drill script ships in `cliproxy-stack` commit `073123b`; this repository only records the result.
- [x] The stale `.ai/` draft in `.worktrees/memory-and-research-contract` is resolved by the merge, not by reconciliation: the contract landed as `46a587a` on `docs/repo-memory-contract`, merged here by `7be1cfc`, and that branch never committed an `.ai/` tree. Its draft stays local scratch and does not re-enter this repository.

- [ ] Apply the OpenCode price and limit overlay on the gateway stack: `odd/tasks/cliproxyapi-opencode-price-overlay-20261207.md`, branch `dev` of `cliproxy-stack`/`cliproxy-store`. Blocked on that domain, not on this repository. Done when `/v1/models` reports the real context per `go/*` route and `go/beam-free` is gone.
- [ ] Confirm whether the gateway `openai-compatibility` block honours `max-context-length` at all; the ticket's check A2 is the only proof, and a silently ignored field is a documented failure rather than a pass.
- [ ] Establish whether the documented per-Go-model `go` block (`monthly_usage`, `limited_regions`, `zdr`, `training`) appears on a Go Plus workspace; it is absent on this Go workspace.

## Tech debt

- [x] Memory arbitration is prose only; a `aimem` check that flags an ADR/`.ai/` contradiction would make it testable. Delivered in `46db7b9` as `scripts/memory-arbitration.mjs` with `scripts/memory-arbitration.test.mjs`, cited by `README.md` and `SKILL.md`; `node scripts/memory-arbitration.mjs` exits 0 with no contradiction recorded in the memory files.
- [ ] Engram project naming depends on the checkout basename; `worktree-*` checkouts resolve to a different name unless `manifest.yml` is read. `AGENTS.md` now requires reading it before an Engram write; paid off when the rule proves itself in a worktree session.

## Out of scope

- Runtime compaction is not this repository's work. The trigger, the reserve and the WebSocket reset are executed by the Pi runtime and the CLIProxyAPI provider extension; `references/context-budget.md` documents them to size a recommendation, and no task here triggers, schedules or verifies a compaction.
