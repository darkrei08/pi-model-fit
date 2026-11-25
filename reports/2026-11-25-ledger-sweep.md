# ODD ledger sweep (2026-11-25)

Scope: reconcile `pending` / `in_progress` rows in `odd/tasks/` against Git and GitHub evidence. Ledgers are treated as evidence, not truth. No dated report was rewritten and no issue, PR, branch or remote state was changed.

## Method

- Row candidates: `grep -rnE "\| (pending|in_progress) \||Commit: pending" odd/tasks`.
- Closure evidence: `git merge-base --is-ancestor <sha> origin/main` (push/merge state), `git show <sha> --stat`, `git log --diff-filter=A -- <path>`, `gh pr view <n> --json`, and the live host state for install rows.
- A row is set to `done` only when a named commit carries the deliverable, and to `blocked` only with a reproducible blocker.

Baseline at sweep time: `HEAD` `986aed5` on `feat/orchestrated-task-completion-20261125`, `origin/main` `98e9057`, working tree clean apart from this sweep.

## Rows closed

`odd/tasks/fast-anything-integration-20261122.md` (T1-T6, were `in_progress`/`pending`)

- `eca1c28 docs(model-fit): record independent fast-anything verification` is an ancestor of `origin/main` and records the verifier PASS (L8).
- `dbdb30a feat(perf): add read-only fast-anything profiling` exists on branch `perf/fast-anything-integration` (unmerged, never pushed) and contains `scripts/fast-anything.mjs`, `scripts/fast-anything.test.mjs` and `reports/2026-11-22-fast-anything-scan.md`. It is cited as the worktree commit, not as merged work.
- Live host still matches L4: `fast-anything --version` -> `fast-anything 0.7.0`, `rustc --version` -> `rustc 1.88.0`, `fast-anything` entry present in `/root/.pi/agent/mcp.json`.

`odd/tasks/full-subscription-fit-20261122.md` (T2, was `in_progress`)

- L4 records the full stack run and `53206bf feat(model-fit): run subscription-aware full fit` is an ancestor of `origin/main`.

`odd/tasks/release-v030-local-install-20261122.md` (T6, was `in_progress` for an unpushed commit)

- `2b58bc7 docs(model-fit): record v0.3.0 release evidence` is now an ancestor of `origin/main`; the push was executed in the complete-model-research ledger L5. npm registry publication remains `NOT RUN` with no package manifest.

`odd/tasks/cliproxy-provider-model-refresh-20261121.md` (T1-T5, were `Commit: pending`)

- `bc7b9de feat(model-fit): read the authenticated gateway catalog` and `7b25714 feat(model-fit): sync live CLIProxyAPI models and prices` are ancestors of `origin/main`; both carry tests.
- `reports/2026-11-21-comparison.md` (added in `3776886`) is the dated comparison report for T2/T5. L5's "report written below" had no inline section, so the row now names the real artifact.

`odd/tasks/resolve-prs-and-model-refresh-20261122.md` (T12, trailing `commit and push pending this step`)

- `b86297e docs(model-fit): report PR resolution and model evaluation` is an ancestor of `origin/main`.

`odd/tasks/model-role-catalog-refresh-20261026.md` (prose claim `pending a separate delivery decision`)

- GitHub evidence: PR #16 is `MERGED` at `2026-10-26T22:08:31Z` with merge commit `43b26c1`, and its file list includes this ledger. PR #15 is `CLOSED`.

## Row marked blocked

`odd/tasks/complete-model-research-and-canonical-fit-20261122.md` (T6, was `in_progress`)

- `git -C /root/git/personale/dotenv status --short` still lists `setup_env.sh`, `pi/agent/extensions/model-preflight.mjs` and `pi/agent/extensions/model-preflight.test.mjs` as modified, so the two fixes recorded as blocked in L10/L11 are still uncommitted. The row now reads `blocked` with that command and reason instead of an indefinite `in_progress`.

## Not swept

`odd/tasks/provider-diversification-20261026.md` (T1-T4, `Commit: pending`)

- No superseding commit exists. No dotenv commit in the `2026-10-26`/`2026-10-27` window adds native-provider fallbacks behind the gateway primaries (`git log --since=2026-10-25 --until=2026-10-29` in dotenv), and the supported-only 300K policy text is absent from `SKILL.md` and `references/` (`grep -rniE "300k|supported-only" references/*.md SKILL.md` returns nothing). The rows stay open until that work is either delivered or explicitly dropped.

Deliberately untouched: `odd/tasks/model-fit-benchmarks-skillopt.md` and `odd/tasks/opencode-go-cliproxyapi-free-role-fit.md` rows carry per-row commits but no `pending` marker, and `odd/tasks/close-open-work-data-search-gate-20261122.md` L2 is a historical log entry, not a status row.

## Validation

- `git diff --check` -> PASS.
- `grep -rnE "\| (pending|in_progress) \||Commit: pending" odd/tasks` -> only the four `provider-diversification` rows above remain.
- `git merge-base --is-ancestor` run for `eca1c28`, `53206bf`, `2b58bc7`, `bc7b9de`, `7b25714`, `3776886`, `b86297e`, `43b26c1` -> all report YES against `origin/main`; `dbdb30a` correctly reports NO and is cited as an unmerged worktree commit.

Not verified: the actual fast-anything and MCP host behaviour was only spot-checked with `--version` and the `mcp.json` entry, not re-probed end to end; the `perf/fast-anything-integration` worktree commits in the other fourteen repositories were read from the ledger, not re-inspected.

Left untouched: `reports/2026-11-25-worktree-triage.md` was already untracked in the worktree and is not part of this sweep.
