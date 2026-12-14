# Weekly refresh

The site is rebuilt by GitHub Actions on every push. The **evidence** is not: the gateway
listens on this host, and a runner cannot reach `127.0.0.1:8317`. So the data refresh runs
here, weekly, and pushes the result.

## What runs

`scripts/weekly-refresh.mjs`, in order:

1. `cliproxyapi-sync` reads the live gateway model list and the public models.dev prices.
2. `opencode-overlay --check` verifies the committed overlay still traces to the newest
   `references/opencode-api/<date>-catalog.derived.json`.
3. `observed-usage` and `ingest-benchmarks` refresh spend and independent benchmark rows.
4. `report.mjs` writes `reports/<date>.md`.
5. The Pages build runs into a scratch directory, so a broken page never reaches the commit.
6. If anything changed, it commits and pushes. The Pages workflow then republishes the site.

It refuses to run on a dirty worktree, because the evidence commit would otherwise sweep
unrelated edits in. `--dry-run` stops before the commit, `--no-push` stops before the push.

## When a step fails

The first failing step stops the evidence steps and records an outcome:
`failed` when no step completed, `partial` when some did, plus the failed step and the
first line of its error. The dated report gains a `Weekly refresh outcome` section
(`weekly-refresh.mjs` passes the outcome to `report.mjs` via `WEEKLY_REFRESH_OUTCOME`;
when the report step itself fails, the section is appended to the dated report instead).
One stable GitHub issue, `Weekly refresh failed`, is opened or updated — searched by
exact title, labelled `weekly-refresh-failed` plus the canonical `needs-triage`
(both ensured with `gh label create --force`, idempotent; if either cannot be ensured
surfacing degrades to a log line instead of filing outside triage; every `gh` call passes
`--repo darkrei08/pi-model-fit`, overridable via `GH_REPO`) —
and the next green run closes it. All `gh` calls go through `scripts/lib/weekly-refresh-outcome.mjs`
with the binary from `GH_BIN` (default `gh`), so tests inject a fake runner and never
touch the network; a missing `gh` only logs a degradation line and never masks the
original failure. On any non-green outcome the site build and the commit/push are skipped,
so the last good build stays live, and the process exits non-zero.

## Install the timer

```bash
sudo cp ops/weekly-refresh.service ops/weekly-refresh.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now weekly-refresh.timer
systemctl list-timers weekly-refresh.timer
```

## Dedicated weekly worktree (host recovery, 2026-12-14, #259)

The service must not run in an interactive checkout: the first scheduled
elapse (2026-12-14 06:17:13 CET) failed because the main clone held eight
uncommitted paths from a manual session. Recovery on this host:

- The dirty main-clone state was preserved verbatim on local branch
  `checkpoint/weekly-recovery-20261214` (not pushed), then the clone was
  fast-forwarded clean to `origin/main` (`ff5c163`, v0.8.0).
- A dedicated worktree `/root/git/personale/pi.dev/pi-model-fit-weekly` on
  branch `weekly/evidence-refresh` (tracking `origin/dev`) is owned solely
  by the timer. Interactive/research sessions never work there, so a running
  workflow cannot dirty the timer's tree; the script's dirty-tree guard
  stays as the backstop.
- Drop-in `/etc/systemd/system/weekly-refresh.service.d/override.conf`
  (the installed unit file itself is untouched) sets that
  `WorkingDirectory` and two `ExecStartPre` steps: `git fetch origin dev`
  then `git rebase origin/dev`, so each run rebases the weekly evidence
  commits onto the newest dev before executing. A failed fetch/rebase does
  not mask the script's dirty-tree refusal, which fails the run visibly.
- Verified before enabling: `node scripts/weekly-refresh.mjs --dry-run` in
  the dedicated worktree → outcome ok, exit 0 (quota-move skipped in
  dry-run, no routing change). A dry-run is not a production execution;
  #259 closes only after a real scheduled run succeeds.
- Weekly evidence commits land on `weekly/evidence-refresh` and are pushed
  by the script; merge that branch to dev through the normal PR path.
- Rollback: remove the drop-in (`sudo rm /etc/systemd/system/weekly-refresh.service.d/override.conf`,
  `sudo systemctl daemon-reload`) and remove the worktree
  (`git worktree remove /root/git/personale/pi.dev/pi-model-fit-weekly`);
  the unit falls back to the main clone checkout. The checkpoint branch
  keeps the pre-recovery main-clone state on this host.
- No `EnvironmentFile` is set by the drop-in: live quota legs (#192) stay a
  separate operator provisioning question and never block this path.

Monday 06:15 local, with `Persistent=true` so a machine that was off catches up.
`journalctl -u weekly-refresh -n 50` shows the last run.

## What it does not do

- It does not fetch the official OpenCode catalog. That snapshot is added by hand when the
  vendor publishes a new one (raw payload local and gitignored; only the derived
  `<date>-catalog.derived.json` is committed); the overlay check then fails loudly instead of drifting.
- It does not touch the live Pi `models.json`. The overlay stays a proposal.
- It does not run a benchmark. The four-task run needs the local harness, which is not in
  this repository.
