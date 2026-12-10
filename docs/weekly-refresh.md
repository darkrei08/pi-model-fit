# Weekly refresh

The site is rebuilt by GitHub Actions on every push. The **evidence** is not: the gateway
listens on this host, and a runner cannot reach `127.0.0.1:8317`. So the data refresh runs
here, weekly, and pushes the result.

## What runs

`scripts/weekly-refresh.mjs`, in order:

1. `cliproxyapi-sync` reads the live gateway model list and the public models.dev prices.
2. `opencode-overlay --check` verifies the committed overlay still traces to the newest
   `references/opencode-api/<date>-catalog.derived.json`.
3. `report.mjs` writes `reports/<date>.md`.
4. The Pages build runs into a scratch directory, so a broken page never reaches the commit.
5. If anything changed, it commits and pushes. The Pages workflow then republishes the site.

It refuses to run on a dirty worktree, because the evidence commit would otherwise sweep
unrelated edits in. `--dry-run` stops before the commit, `--no-push` stops before the push.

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
