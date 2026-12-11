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

Monday 06:15 local, with `Persistent=true` so a machine that was off catches up.
`journalctl -u weekly-refresh -n 50` shows the last run.

## What it does not do

- It does not fetch the official OpenCode catalog. That snapshot is added by hand when the
  vendor publishes a new one (raw payload local and gitignored; only the derived
  `<date>-catalog.derived.json` is committed); the overlay check then fails loudly instead of drifting.
- It does not touch the live Pi `models.json`. The overlay stays a proposal.
- It does not run a benchmark. The four-task run needs the local harness, which is not in
  this repository.
