# TODO & tech debt

> Open work and known debt. `- [ ]` open, `- [x]` done.

## Open

- [x] Console map #123 complete: MF-01..MF-16 done; v0.5.0 (A+B) and v0.6.0 (C) published. Residuals: live TUI not driven (headless), quota gate unknown until a source emits remaining (Keeper wired, absent here), 59 context drifts advisory (0 invalid), MF-14 revisit trigger = production-scale usage scan.

- [x] #13: runtime refresh is ported to `scripts/lib/runtime-refresh.mjs` and wired in the extension (`a31876f`, `2611aa3`, `3ebc499`, `24ef468`); the remaining gate is one live `/model-fit-refresh` run in a restarted Pi session with the updated package. Evidence 2026-12-11: `node scripts/model-fit.mjs refresh` exit 0, stdout `model preflight: unknown; models=0; ready-groups=0; cache=refreshed`, cache `~/.cache/pi-model-fit/preflight.json` mtime 2026-12-11T12:28:36+01:00 -> 2026-12-11T12:29:53+01:00; `node scripts/model-fit.mjs context check` exit 0; `node --test scripts/runtime-refresh.test.mjs scripts/weekly-refresh.test.mjs scripts/preflight.test.mjs` exit 0, 43 pass / 0 fail (16+18+9).

- [x] `delivery` facet: decision A taken 2026-12-11 (`references/research/2026-12-11-delivery-facet.md`) and implemented same day: per-request Keeper `reasoning_effort_sent` rows (1,409 of 85,739 usage events, all exact-match, in `references/sent-effort-observations.json` `perRequest`) satisfy the delivery floor labeled `sent`, ranked below `declared` via `CONFIDENCE_RANK` in `rank-check.mjs` compareKey; aggregated gateway-log rows stay evidence-only; never relabeled `verified`. Rank-check assignments unchanged (15/15), 467/467 tests pass. Evidence 2026-12-11: `references/research/2026-12-11-delivery-facet.md` (per-request `sent` recommended; decision pending operator).
- [x] Universe gap closed 2026-12-11 (Option 1 adopted): dated OpenCode Go snapshot `references/opencode-go-sync/2026-12-11/` (39 rows: 37 official endpoint + `hy3`/`hy4-preview` models.dev fill, labelled third-party-claim) joins the `rank-check.mjs` universe set only (candidate catalog unchanged, assignments unchanged 15/15); 5 context-0 workflow aliases leave the universe by definition; authenticated gateway refresh succeeded (`references/gateway-sync/2026-12-11/`, 100 models). Gap 38 -> 0 in this environment (39 at #94 time). Evidence 2026-12-11: `references/research/2026-12-11-universe-gap.md`; `node scripts/rank-check.mjs` universe line before/after in ticket T1 report.
- [x] Applied the verified one-hunk drift fix on 2026-12-09: `openai-codex/gpt-6.1-sol` contextWindow 272000 -> 500000 in `~/.pi/agent/models.json` (its pricing tier boundary stays 272000). The installed `pi-model-fit` moved from 0.4.11 to 0.4.14 and the settings pin to `npm:pi-model-fit@0.4.14`.
- [x] #104: the labeled vendor-claim `maxOutput` is in the catalog (`ea3dcc6`), the runtime shape still wins and the floor stays hard (`references/research/2026-12-09-maxoutput-provenance.md`). Unblocking output floors needs the gateway to publish a limit or an operator-declared `max_tokens`.
- [x] #103: delivery confidence is explicit (`verified` | `declared` | `sent` | `none`), and `declared` is labeled, never reported as verified (`references/research/2026-12-09-delivery-confidence.md`). The upstream check found no applied-effort carrier: CLIProxyAPI records reasoning token counts, not the effort level.
- [ ] Apply the three assignments the algorithm can currently justify, and the 3 catalog rows with `maxOutput: null` or no price that block capacity checks. Evidence 2026-12-11: `references/research/2026-12-11-universe-gap.md` (3 assignments named; the 3-row set is not identifiable as stated — counts and missing pin recorded there; decision pending operator).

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
