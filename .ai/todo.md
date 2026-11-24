# TODO & tech debt

> Open work and known debt. `- [ ]` open, `- [x]` done.

## Open

- [ ] Populate and commit `.engram/chunks/` with `aimem sync`. Until then `.ai/` is the only durable layer and a fresh clone rehydrates nothing.
- [ ] v0.4.0 release evidence alignment in the core work unit (T2) is still open; the report output guard (`a442d6a`) is done.
- [ ] Cite the backup restore drill evidence in this memory once the gateway stack work unit completes one, and record the date and command.
- [ ] Reconcile this contract with the uncommitted `.ai/` draft in `.worktrees/memory-and-research-contract` when that work unit lands, so the repository keeps one memory tree.

## Tech debt

- [ ] Memory arbitration is prose only; a `aimem` check that flags an ADR/`.ai/` contradiction would make it testable.
- [ ] Engram project naming depends on the checkout basename; `worktree-*` checkouts resolve to a different name unless `manifest.yml` is read. Paid off when every agent reads the manifest first.
