# TODO & tech debt

> Open work and known debt. `- [ ]` open, `- [x]` done.

## Open

- [ ] `delivery` facet: record the effort a route's backend actually applied, so the 12 roles that now return `insufficient evidence` can be ranked. This is the #78 gap and the only blocker on the recommendation algorithm producing more than 3 assignments out of 15.
- [ ] Universe gap: 106 of the 127 live routes have no row in `references/gateway-sync/2026-11-21` catalog. Refresh the snapshot or declare the missing routes unroutable.
- [ ] Local `models.json` understates `openai-codex/gpt-6.1-sol` context at 272K against pi.dev's 500K (`node scripts/drift.mjs` exits 1).
- [ ] Apply the three assignments the algorithm can currently justify, and the 3 catalog rows with `maxOutput: null` or no price that block capacity checks.

- [x] Populate and commit `.engram/chunks/` with `aimem sync`. Delivered in `6815a5c`: `.engram/manifest.json` and two chunk files are tracked, so a fresh clone rehydrates the cache contract.
- [x] Current release note added in `RELEASE_NOTES.md`; `v0.4.0` tag and GitHub release remain unchanged.
- [x] `RELEASE_NOTES.md` holds the published `v0.4.1` note, not a draft: annotated tag `v0.4.1` (`9fdf29c`) points at `98e9057` and is on `origin`, so the evidence delta is public. `v0.4.0` stays annotated tag `9bc4600` on commit `eca1c28` and was not rewritten.
- [x] Backup restore drill cited (evidence owned by the gateway stack domain): 2026-11-25, `./scripts/backup-local.sh` then `./scripts/restore-drill.sh` in `cliproxy-stack`, exit 0, dump `data/backups/keeper-20261125T080251Z.dump`, restic snapshot `01fa0ff4` tagged `dump:20261125T080251Z` and present in `data/backups/restic-repo`. The drill script ships in `cliproxy-stack` commit `073123b`; this repository only records the result.
- [x] The stale `.ai/` draft in `.worktrees/memory-and-research-contract` is resolved by the merge, not by reconciliation: the contract landed as `46a587a` on `docs/repo-memory-contract`, merged here by `7be1cfc`, and that branch never committed an `.ai/` tree. Its draft stays local scratch and does not re-enter this repository.

## Tech debt

- [x] Memory arbitration is prose only; a `aimem` check that flags an ADR/`.ai/` contradiction would make it testable. Delivered in `46db7b9` as `scripts/memory-arbitration.mjs` with `scripts/memory-arbitration.test.mjs`, cited by `README.md` and `SKILL.md`; `node scripts/memory-arbitration.mjs` exits 0 with no contradiction recorded in the memory files.
- [ ] Engram project naming depends on the checkout basename; `worktree-*` checkouts resolve to a different name unless `manifest.yml` is read. `AGENTS.md` now requires reading it before an Engram write; paid off when the rule proves itself in a worktree session.

## Out of scope

- Runtime compaction is not this repository's work. The trigger, the reserve and the WebSocket reset are executed by the Pi runtime and the CLIProxyAPI provider extension; `references/context-budget.md` documents them to size a recommendation, and no task here triggers, schedules or verifies a compaction.
