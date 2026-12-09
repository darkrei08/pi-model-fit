# TODO & tech debt

> Open work and known debt. `- [ ]` open, `- [x]` done.

## Open

- [ ] `delivery` facet: the applied effort has no carrier (#92), so the open question is a schema decision: may the ranking accept the post-clamp sent value as a weaker, labeled state? Then #93 records it with request-log correlation.
- [ ] Universe gap is 39 after #94: 32 `opencode-go/*` (outside any CLIProxyAPI snapshot), 5 workflow aliases, 2 needing an authenticated gateway read. Decide between an OpenCode Go snapshot or declaring them unroutable.
- [ ] Apply the verified one-hunk drift fix (`openai-codex/gpt-6.1-sol` contextWindow 272000 -> 500000 in `~/.pi/agent/models.json`); the patch is verified in the note from #95 but the runtime file needs operator approval.
- [ ] Apply the three assignments the algorithm can currently justify, and the 3 catalog rows with `maxOutput: null` or no price that block capacity checks.

- [x] Populate and commit `.engram/chunks/` with `aimem sync`. Delivered in `6815a5c`: `.engram/manifest.json` and two chunk files are tracked, so a fresh clone rehydrates the cache contract.
- [x] Current release note added in `RELEASE_NOTES.md`; `v0.4.0` tag and GitHub release remain unchanged.
- [x] `RELEASE_NOTES.md` holds the published `v0.4.1` note, not a draft: annotated tag `v0.4.1` (`9fdf29c`) points at `98e9057` and is on `origin`, so the evidence delta is public. `v0.4.0` stays annotated tag `9bc4600` on commit `eca1c28` and was not rewritten.
- [x] Backup restore drill cited (evidence owned by the gateway stack domain): 2026-11-25, `./scripts/backup-local.sh` then `./scripts/restore-drill.sh` in `cliproxy-stack`, exit 0, dump `data/backups/keeper-20261125T080251Z.dump`, restic snapshot `01fa0ff4` tagged `dump:20261125T080251Z` and present in `data/backups/restic-repo`. The drill script ships in `cliproxy-stack` commit `073123b`; this repository only records the result.
- [x] The stale `.ai/` draft in `.worktrees/memory-and-research-contract` is resolved by the merge, not by reconciliation: the contract landed as `46a587a` on `docs/repo-memory-contract`, merged here by `7be1cfc`, and that branch never committed an `.ai/` tree. Its draft stays local scratch and does not re-enter this repository.

- [x] Apply the OpenCode price and limit overlay on the gateway stack: done 2026-12-07 in `cffa73e`. 37 of 38 `go/*` routes declare `max-context-length` from the 2026-12-06 overlay, `go/beam-free` is removed, `/v1/models?client_version=pi` reports the real window, and `pi --list-models` agrees once the provider cache is dropped. Evidence in `odd/tasks/cliproxyapi-opencode-price-overlay-20261207.md`; the remaining defaults are recorded in the store ADR 0005.
- [x] Confirm whether the gateway `openai-compatibility` block honours `max-context-length`: yes, but only on `/v1/models?client_version=pi`, where it becomes `context_window`. The same block has no output-token field, so `max_tokens` stays absent and Pi keeps its 16384 default.
- [ ] Establish whether the documented per-Go-model `go` block (`monthly_usage`, `limited_regions`, `zdr`, `training`) appears on a Go Plus workspace; it is absent on this Go workspace.
- [ ] Declare `max-context-length` for any `go/*` route the official catalog adds after 2026-12-06; `go/hy4-preview` is the one route still on the 272000 default because the catalog publishes no window for it.

## Tech debt

- [x] Memory arbitration is prose only; a `aimem` check that flags an ADR/`.ai/` contradiction would make it testable. Delivered in `46db7b9` as `scripts/memory-arbitration.mjs` with `scripts/memory-arbitration.test.mjs`, cited by `README.md` and `SKILL.md`; `node scripts/memory-arbitration.mjs` exits 0 with no contradiction recorded in the memory files.
- [ ] Engram project naming depends on the checkout basename; `worktree-*` checkouts resolve to a different name unless `manifest.yml` is read. `AGENTS.md` now requires reading it before an Engram write; paid off when the rule proves itself in a worktree session.

## Out of scope

- Runtime compaction is not this repository's work. The trigger, the reserve and the WebSocket reset are executed by the Pi runtime and the CLIProxyAPI provider extension; `references/context-budget.md` documents them to size a recommendation, and no task here triggers, schedules or verifies a compaction.
