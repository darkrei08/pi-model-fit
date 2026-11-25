# Worktree and branch triage - 2026-11-25

Read-only audit. No branch, ref, worktree directory, file or remote ref was deleted,
pruned, moved, merged, pushed, or closed while producing this report.
All commands below were executed as-is; the raw output is the evidence quoted in the tables.

## Snapshot

| Item | Value |
| --- | --- |
| Snapshot time (UTC) | 2026-11-25T14:24:54Z |
| Repository | `/root/git/personale/pi.dev/pi-model-fit` |
| `main` | `98e9057` 2026-11-25 `docs(release): publish v0.4.1 evidence and today report` |
| `origin/main` | `98e9057` (in sync with local `main`) |
| Checkout under audit | `feat/orchestrated-task-completion-20261125` @ `6815a5c` |
| Local branches | 37 |
| Branches merged into `main` | 15 (14 branches + `main`) |
| Branches not merged into `main` (per ancestry) | 22 |
| Remote-tracking branches | 18 |
| Worktrees | 48 (18 branch-attached, 30 detached) |
| Worktrees in `.worktrees/` | 46, about 725 MiB total |
| Open pull requests | 0 |

Caveat: worktree and branch counts moved during the audit (46 -> 48 worktrees, 35 -> 37
branches) because other agents were provisioning worktrees in parallel. Re-run the
commands in "Method" before acting on any row.

## Method

```
git branch --merged main
git branch --no-merged main
git branch -a
git worktree list --porcelain
git worktree prune --dry-run -v      # no output: no stale administrative entries
gh pr list --state all --limit 200
gh pr view <n> --json number,state,headRefName,headRefOid,mergeCommit,mergedAt,closedAt,title
git cherry main <branch>             # patch-equivalence check
git merge-base --is-ancestor <ref> main
git rev-list --count main..<branch> / <branch>..main
git branch --contains <sha>          # for detached heads
git status --porcelain               # per worktree, dirtiness
git diff --check
```

`git diff --check` at report time: exit 0, no whitespace errors.

## A. Merge candidates: local branches already merged into `main`

All tips below are ancestors of both `main` and `origin/main`, and none of them has an
`origin/<branch>` remote ref, so removing the local refs would lose nothing that is not
already published. SHA and merge evidence included; deletion is proposed, not performed.

| Branch | Tip SHA | Last commit | In `origin/main` | Remote ref | Worktree |
| --- | --- | --- | --- | --- | --- |
| `docs/repo-memory-contract` | `46a587a` | 2026-11-25 | yes | none | `.worktrees/docs-repo-memory-contract` |
| `feat/research-contract-hardening` | `9de5bc5` | 2026-11-25 | yes | none | `.worktrees/research-contract-hardening` |
| `fix/report-output-guard` | `a442d6a` | 2026-11-25 | yes | none | `.worktrees/report-output-guard` |
| `feat/memory-and-research-contract` | `0078154` | 2026-11-23 | yes | none | `.worktrees/memory-and-research-contract` (dirty, see F) |
| `docs/v040-model-indexes` | `3853553` | 2026-11-25 | yes | none | none |
| `worktree/quiet-meadow-552d` | `e9e7e3e` | 2026-10-26 | yes | none | `/root/.herdr/worktrees/pi-model-fit/worktree-quiet-meadow-552d` |
| `refactor/split-history` | `6b0c04e` | 2026-11-21 | yes | none | none |
| `slice/s1` | `f45ee53` | 2026-11-21 | yes | none | none |
| `slice/s2` | `58aa22a` | 2026-11-21 | yes | none | none |
| `slice/s3` | `0ee6e65` | 2026-11-21 | yes | none | none |
| `slice/s4a` | `6a93ee9` | 2026-11-21 | yes | none | none |
| `slice/s4b` | `bc7b9de` | 2026-11-21 | yes | none | none |
| `slice/s4c` | `3776886` | 2026-11-21 | yes | none | none |
| `slice/s4d` | `6b0c04e` | 2026-11-21 | yes | none | none |

Notes:
- `slice/s4d` and `refactor/split-history` share tip `6b0c04e`, so they are the same content
  under two names.
- `worktree/quiet-meadow-552d` is a leftover worktree branch whose tip `e9e7e3e` is exactly the
  PR 18 merge commit (`docs(odd): record cross-repo delivery corrections`); its worktree lives
  outside the repository at `/root/.herdr/worktrees/...`.
- Main-line integration commits for the three 2026-11-25 branches:
  `43958a7 merge: integrate fix/report-output-guard`,
  `7be1cfc merge: integrate docs/repo-memory-contract`,
  `3cb3b37 merge: integrate feat/research-contract-hardening`.

## B. Unmerged local branches (not ancestors of `main`)

"Ahead/behind" is `git rev-list --count main..<b>` / `git rev-list --count <b>..main`.
Owner is the author of the branch tip. Every branch listed here has 0 open PRs; the PR
column is the last known PR state from `gh pr list --state all`.

| Branch | Tip SHA | Last commit | Ahead/behind | PR | Owner | Next step |
| --- | --- | --- | --- | --- | --- | --- |
| `archive/pre-split-main` | `8349b8d` | 2026-11-21 | 14/77 | none | darkrei08 | Keep as archival snapshot of the pre-split history (66 files, 77 commits behind). Do not merge; explicitly exclude from cleanup. |
| `feat/orchestrated-task-completion-20261125` | `6815a5c` | 2026-11-25 | 2/0 | none | darkrei08 | Active checkout of this audit. Carries the orchestration transport commit `986aed5` plus `.engram/` cache. Review and open a PR when the orchestration work is finished. |
| `docs/memory-docs` | `986aed5` | 2026-11-25 | 1/0 | none | darkrei08 | Sibling branch of the orchestration commit, worktree `.worktrees/memory-docs` has 5 uncommitted files: live work, leave alone. |
| `feat/memory-arbitration-check` | `986aed5` | 2026-11-25 | 1/0 | none | darkrei08 | Sibling branch, worktree `.worktrees/memory-check` has 2 untracked `scripts/memory-arbitration.*`: live work, leave alone. |
| `feat/researched-role-pack` | `f2c41c8` | 2026-10-26 | 6/85 | #16 MERGED (`43b26c1`) | darkrei08 (agent commit as root) | Content already in `main`: `git cherry` cannot see it because `43b26c1` is a squash commit, and `43b26c1` is an ancestor of `main`. Only the stale branch ref remains; safe to delete after a `git diff main <b>` sanity check. |
| `docs/rubric-sources` | `55a4f41` | 2026-10-31 | 1/83 | #36 CLOSED | darkrei08 (agent commit as root) | `references/rubric.md` at the tip is byte-identical to `main`: PR was closed but the single change is present. Verify, then delete. |
| `audit/model-fit-skillopt` | `1df6b90` | 2026-10-24 | 1/85 | #38 CLOSED | darkrei08 (agent commit as root) | One commit `fix(model-fit): fail closed on unavailable recommendations` plus `reports/2026-10-24-audit.md`, neither in `main`. Decide whether the fail-closed fix is still wanted; otherwise drop. |
| `docs/comparison-rubric` | `8c95551` | 2026-10-31 | 1/83 | #34 CLOSED | darkrei08 (agent commit as root) | Adds `reports/2026-10-31-comparison-rubric.md`, absent from `main`. Re-propose as a fresh docs PR or drop. |
| `docs/market-assignment` | `3b2a226` | 2026-10-31 | 3/83 | #35 CLOSED | darkrei08 (agent commit as root) | Adds `reports/2026-10-31-market-assignment.md`, absent from `main`. Re-propose or drop. |
| `docs/free-go-model-fit` | `872c340` | 2026-10-31 | 4/83 | #32 CLOSED | darkrei08 (agent commit as root) | Adds `reports/2026-10-31-free-go-model-fit.md`, absent from `main`; also carries the superseded wayfinder restructure. Rebase the report only, or drop. |
| `feat/free-failover-models` | `d2d927b` | 2026-10-31 | 5/83 | #31 CLOSED | darkrei08 (agent commit as root) | Adds `reports/2026-10-31-free-failover-models.md` plus the superseded wayfinder restructure. Same decision as above. |
| `docs/live-gateway-model-fit-2026-10-22` | `7103165` | 2026-10-22 | 2/85 | #12 CLOSED | darkrei08 (agent commit as root) | Adds `reports/2026-10-22-cliproxy-live.{md,json}` and edits `reports/2026-10-21.md`; absent from `main`. Re-propose or drop. |
| `feat/model-routing-wayfinder` | `88fbc23` | 2026-10-29 | 3/83 | #30 CLOSED | darkrei08 (agent commit as root) | Root of the superseded October restructure lineage (`docs/free-go-model-fit`, `feat/free-failover-models` depend on it, `origin/feat/model-routing-wayfinder` exists). Treat as dead lineage and decide once for all three. |
| `feat/prompt-cache-optimization` | `39cd3c8` | 2026-10-27 | 17/85 | #37 CLOSED | darkrei08 (agent commit as root) | 38 files of October-era work on top of the dead lineage. Pushed to `origin`, so nothing is lost locally. Close as superseded. |
| `feat/runtime-model-refresh-extension` | `cae3082` | 2026-10-26 | 16/85 | #14 CLOSED | darkrei08 (agent commit as root) | 33 files of October-era work, same lineage. Pushed to `origin`. Close as superseded. |
| `perf/fast-anything-integration` | `dbdb30a` | 2026-11-22 | 1/16 | none | darkrei08 | Real unmerged content: `scripts/fast-anything.mjs`, its test, `reports/2026-11-22-fast-anything-scan.md`, task file. No remote copy. Needs a PR or an explicit drop decision. |
| `research/cpa-v812-deltas` | `74dd3bc` | 2026-11-25 | 1/12 | none | darkrei08 | One file `research/cpa-v812-deltas/FINDINGS.md`, pushed to `origin`. Research output awaiting integration. |
| `research/data-stack-mcp` | `c71eb5c` | 2026-11-25 | 1/12 | none | darkrei08 | One file `research/data-stack-mcp/FINDINGS.md`, pushed to `origin`. Same. |
| `research/evidence-inventory` | `74b674c` | 2026-11-25 | 1/12 | none | darkrei08 | One file `research/evidence-inventory/FINDINGS.md`, pushed to `origin`. Same. |
| `research/skillopt-improver` | `1a9d7f3` | 2026-11-25 | 1/12 | none | darkrei08 | One file `research/skillopt-improver/FINDINGS.md`, pushed to `origin`. Same. |
| `review/rdd-slices-20261123` | `8e4bfe2` | 2026-11-23 | 5/16 | none | darkrei08 | Split-replay of the subscription-fit review; 14 files, no remote copy, worktree `.worktrees/rdd-slices`. Superseded by `review/rdd-slices-raw-split` for the raw chunks; keep until the 2026-11-22 review is closed. |
| `review/rdd-slices-raw-split` | `99805a4` | 2026-11-23 | 25/16 | none | darkrei08 | 19 raw-chunk commits replayed on top of `eca1c28`, 15 files, worktree `.worktrees/rdd-raw`, no remote copy. Still relevant to the 2026-11-22 review; do not delete while that review is open. |

Remote-only dead refs (no local branch, no PR state changes recorded): `origin/docs/review-ledger-correction`
(`a75df98`, PR #18 MERGED as squash `e9e7e3e`) and `origin/research/canonical-model-deltas`
(`1d0a7a3`, single `FINDINGS.md`, no PR). Neither was touched.

## C. Detached worktrees (30)

Every detached head is clean (0 modified/untracked entries) and reachable from an existing
branch, so no detached worktree holds unique commits.

| Group | Worktrees | Heads | Reachable from | Unique commits |
| --- | --- | --- | --- | --- |
| Raw-chunk replay | `.worktrees/r01` .. `r21` (21) | `0997f48` .. `99805a4` | `review/rdd-slices-raw-split` (all), `r20`/`r21` replay `2bb4b7d`/`eca1c28` | 0 |
| Alphabetical slices | `.worktrees/rdd-a1` .. `rdd-a5` (5) | `86af52c`, `0f579f1`, `2c9977a`, `00acdad`, `8e4bfe2` | `rdd-a1..a4`: both `review/*` branches; `rdd-a5`: `review/rdd-slices-20261123` | 0 |
| Merged slices | `.worktrees/rdd-s1` .. `rdd-s4` (4) | `53206bf`, `64b7abc`, `2bb4b7d`, `eca1c28` | 13 branches including `main` (ancestors of `main`) | 0 |

## D. Worktrees attached to merged branches

| Worktree | Branch | Head | In `main` | Dirty |
| --- | --- | --- | --- | --- |
| `.worktrees/docs-repo-memory-contract` | `docs/repo-memory-contract` | `46a587a` | yes | no |
| `.worktrees/research-contract-hardening` | `feat/research-contract-hardening` | `9de5bc5` | yes | no |
| `.worktrees/report-output-guard` | `fix/report-output-guard` | `a442d6a` | yes | no |
| `.worktrees/memory-and-research-contract` | `feat/memory-and-research-contract` | `0078154` | yes | **9 entries, see F** |
| `/root/.herdr/worktrees/pi-model-fit/worktree-quiet-meadow-552d` | `worktree/quiet-meadow-552d` | `e9e7e3e` | yes | no |

`git worktree prune --dry-run -v` printed nothing: all 48 entries have a live directory,
so there is no stale administrative state to clean up.

## E. Unclean worktrees (exclusion set)

Three worktrees carry uncommitted work and must be excluded from any cleanup:

| Worktree | Branch | Entries |
| --- | --- | --- |
| `.worktrees/memory-and-research-contract` | `feat/memory-and-research-contract` (merged) | `M SKILL.md`, `M references/source-index.json`, `M scripts/doctor.mjs`, `M scripts/doctor.test.mjs`, `M scripts/skillopt.mjs`, `?? .ai/`, `?? scripts/skill-contract.test.mjs`, `?? scripts/skillopt-evidence.json`, `?? scripts/skillopt-evidence.test.mjs` |
| `.worktrees/memory-docs` | `docs/memory-docs` | `M .ai/changelog.md`, `M .ai/todo.md`, `M AGENTS.md`, `M references/context-budget.md`, `M reports/2026-11-25.md` |
| `.worktrees/memory-check` | `feat/memory-arbitration-check` | `?? scripts/memory-arbitration.mjs`, `?? scripts/memory-arbitration.test.mjs` |

The first row is the notable risk: its **branch is merged** while its **worktree is dirty**,
so deleting the worktree or the branch would discard those nine changes. Land or stash them
first.

## F. Proposed cleanup buckets (not executed)

Nothing in this section was run. Kept for a later, approved cleanup pass.

1. Safe to remove after `git diff main <branch>` re-check (merged, no remote ref, clean worktree or no worktree):
   `docs/v040-model-indexes`, `refactor/split-history`, `slice/s1`, `slice/s2`, `slice/s3`,
   `slice/s4a`, `slice/s4b`, `slice/s4c`, `slice/s4d`, `docs/repo-memory-contract`,
   `feat/research-contract-hardening`, `fix/report-output-guard`, `worktree/quiet-meadow-552d`.
2. Needs a content decision first (unmerged, changes absent from `main`):
   `audit/model-fit-skillopt`, `docs/comparison-rubric`, `docs/market-assignment`,
   `docs/free-go-model-fit`, `feat/free-failover-models`, `docs/live-gateway-model-fit-2026-10-22`,
   `feat/model-routing-wayfinder`, `feat/prompt-cache-optimization`,
   `feat/runtime-model-refresh-extension`, `perf/fast-anything-integration`,
   `research/cpa-v812-deltas`, `research/data-stack-mcp`, `research/evidence-inventory`,
   `research/skillopt-improver`, `review/rdd-slices-20261123`, `review/rdd-slices-raw-split`.
3. Never delete: `archive/pre-split-main`, the three unclean worktrees in E, and
   `feat/orchestrated-task-completion-20261125` (current checkout).

Deletion of a branch whose worktree still exists requires removing the worktree first
(`git worktree remove`), which is exactly why nothing was deleted here.

## G. Verification and limits

- `git diff --check`: exit 0.
- `gh pr list --state all`: 19 PRs total, 0 open. Closed-unmerged: #12, #14, #30, #31, #32,
  #34, #35, #36, #37, #38. Merged: #3, #4, #6, #7, #8, #10, #11, #16, #18.
- Identity mismatch worth knowing: the October/November agent commits are authored as
  `root`, while repository content commits are `darkrei08`. Branch ownership in B therefore
  names `darkrei08` as the accountable owner and flags the agent-authored tips.
- `git cherry` reports 0 patch-equivalent commits for every unmerged branch, including
  `feat/researched-role-pack`, whose content did land as squash commit `43b26c1`. Ancestry
  plus tree comparison, not `git cherry` alone, decides the merge verdict.
- An `reports/2026-11-25-worktree-triage` worktree was requested by the task but does not
  exist; this report was produced in the main checkout on
  `feat/orchestrated-task-completion-20261125`.
- Not verified: whether the closed-unmerged reports in B are still factually accurate, and
  whether the four `research/*` FINDINGS files should be integrated. Both need a content
  reviewer, not a triage pass.
