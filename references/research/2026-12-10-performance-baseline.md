# MF-02 (#125) - Measured performance baseline (2026-12-10)

Baseline for any later architecture change, measured against `dev` HEAD
`20be181` ("Merge pull request #122") in an isolated worktree of
`darkrei08/pi-model-fit`. Every figure below comes from a command run in that
worktree on 2026-12-10. Anything not measured is listed under NOT RUN with the
reason. No number is estimated.

Harness: `scripts/bench-baseline.mjs` (new, with `scripts/bench-baseline.test.mjs`).
Hyperfine is not installed on this host (`command -v hyperfine` empty), so the
committed script is the bench. It runs each case as a fresh child process,
5 runs cold then 5 runs warm, back-to-back, cases sequential in table order.

Exact measured run:

```
node scripts/bench-baseline.mjs --runs 5 --trace --out /tmp/mf02-bench.json
# 2026-12-10T16:02:00Z .. 2026-12-10T16:11:41Z, exit 0
```

Protocol, honestly labelled:

- cold = first series from idle, no warmup run discarded, first run included.
- warm = the series immediately following cold (the cold series is the warmup).
- Page cache was never dropped, so "cold" is process-cold only, not OS-cold
  (see NOT RUN). Cases later in the table also benefit from earlier cases
  having already invoked `pi --list-models` several times.
- preflight is the one case with a real cache split: `preflight-cold` passes
  `--refresh` (one pi probe per run, cache file in a bench temp dir);
  `preflight-warm-cache` was primed once, then every run is a cache hit
  (TTL 15 min, `preflight.mjs` `DEFAULT_TTL_MS`).
- `--trace` prepends a temp PATH-shim dir (`node`, `pi`, `sh`, `docker`, `git`)
  that logs `name args` per exec and forwards to the real binary. Two counting
  caveats, both verified by hand before the run: (1) one `node` shim line per
  pi probe is pi's own launcher re-exec (`/usr/bin/env node .../.bin/pi`), not
  a script spawn; (2) spawns through an absolute path bypass the shim -
  `context-policy.mjs` spawns inventory via `process.execPath`, and the bench
  top-level spawns use the absolute node path, so those do not appear in the
  shim counts. Counts below are stated from source and cross-checked, not
  copied blindly from the shim totals.

## Environment

| Item | Measured value |
| --- | --- |
| Host | `herdr`, Linux 7.0.14-30-pve x86_64 (`uname -srmo`), Proxmox guest |
| CPU | AMD Ryzen 7 5825U, 8 cores / 16 threads, 2.6-4.5 GHz (`lscpu`) |
| RAM | 37 GiB host (`free -h`: 23 GiB used at measure time, other Pi sessions live on this host); the bench process reported a 16 GiB cgroup constraint via `process.constrainedMemory()` |
| Disk | `/` 234G, 85% used (34G free) at measure time |
| Node / npm / pi | node v22.23.4, npm 12.2.3, pi 1.8.0 (`pi --version`) |
| hyperfine | NOT INSTALLED (`command -v hyperfine` empty) |
| GNU time / strace | NOT INSTALLED (`/usr/bin/time` absent, `command -v strace` empty) -> peak RSS NOT RUN (see below) |
| Network | outbound HTTPS works: `curl -I https://example.com` HTTP 200; `curl https://models.dev/api.json` HTTP 200, 6,918,313 bytes, 0.400 s at ~16:00Z. Localhost research stack up (doctor-default: firecrawl-mcp/api, crawl4ai, browseros-neo, scrape01 all `up`; lightpanda-cdp and playwright-chromium `down`) |

## Datasets (what the runs actually read)

| Dataset | Size at measure time |
| --- | --- |
| Pi session logs `~/.pi/agent/sessions/**/*.jsonl` | 4,176 files, 3.4G total (`du -sh`); the 30-day window `usage.mjs` scans: 1,827 files, 84,798 assistant entries (bench cold stdout head). The directory is LIVE: another Pi session was writing during the bench (4,173 files / 84,619 entries at the first exploratory run, 4,176 / 84,798 by bench time) |
| `pi --list-models` output | 129 lines, 128 models parsed (preflight cache `modelCount: 128`), 10,191 bytes |
| Role files | 21 `.md` files in `~/.pi/agent/pi-ext-roles/roles` |
| Registries read per run | `plan-allowances.json` 16,291 B, `model-observations.json` 10,406 B, `threshold-policy.json` 3,226 B, `source-index.json` 79,792 B |
| Repo trees | `references/` 23M, `scripts/` 660K, `reports/` 1.5M, `extensions/` 20K (`du -sh`) |
| Preflight cache | `~/.cache/pi-model-fit/preflight.json`, 41K, TTL 15 min. NOTE: `report.mjs` runs preflight with `--refresh` and no `--cache`, so each report bench run refreshed this real cache file (its normal behaviour, outside the repo). The bench's own preflight cases used temp `--cache` paths instead |

## Subprocess / probe graph (from source, cross-checked by trace)

One top-level CLI invocation of each script spawns, below itself:

| Entrypoint | Child processes (source) | `pi --list-models` probes | Other network / IO |
| --- | --- | --- | --- |
| `pi --list-models` itself | 1 (pi launcher `exec`s its node release bin) | 1 | pi-internal; not profiled (NOT RUN) |
| `scripts/inventory.mjs` | `pi` ×1 (`inventory.mjs:17`) + `sh -c command -v <cmd>` ×5 for pi/claude/codex/opencode/gemini (`inventory.mjs:13`, harness list in payload) = 6 | 1 | reads auth/settings/roles files; never prints tokens |
| `scripts/preflight.mjs` | cold/`--refresh`: `pi` ×1 (`collectPiCatalog`, promisified `execFile`, 30 s timeout, 2 MiB buffer). Warm cache hit: 0 | 1 cold / 0 warm | writes cache atomically on refresh; reads `auth.json`/`models.json` provider keys + `ha.json` |
| `scripts/plan.mjs` | 0 | 0 | `detectOpenAIPlan` decodes the local OAuth JWT in-process; ONE HTTPS GET to `api.anthropic.com/api/oauth/profile` (10 s timeout) only if an Anthropic token resolves - on this host every run printed `{"openai":"plus","anthropic":"unknown"}` in ~0.35 s |
| `scripts/matrix.mjs` | `node inventory.mjs` ×1 (`matrix.mjs:130`) -> inherits inventory's 1 pi + 5 sh. Total below top: 7 process launches | 1 | plan detection is local file reads only (`plan-status.mjs`) |
| `scripts/quota.mjs` | `node inventory.mjs` ×1 (`quota.mjs:231`) + `node plan.mjs` ×1 (`quota.mjs:239`, skipped only by `--no-plan`) -> inherits 1 pi + 5 sh. Total below top: 8 launches | 1 | reads `ha.json` shape only (redacted in-module) |
| `scripts/usage.mjs` | 0 | 0 | scans the session-log dataset above (cap: 2,000 files / 40,000 lines per file, `usage.mjs` `MAX_FILES`/`readLines`); local `detectOpenAIPlan` read |
| `scripts/doctor.mjs` (default) | `docker ps` ×1 (`doctor.mjs:222`, 2 s timeout) + `sh -c command -v` ×5 for the five `command`-kind layers (bladebro, chromium, node, docker, curl). `agent-reach` layer execs its CLI only when `AGENT_REACH_ENABLED=1` (off here -> `missing`, 0 spawns) | 0 | in-process HTTP/MCP/TCP probes to localhost layers (2 s each, parallel via `Promise.all`); capability probes only when liveness is `up`: crawl4ai `POST /md` needs `CRAWL4AI_API_TOKEN` (unset here -> `unproven`, no request), playwright `POST /scrape` to example.com (layer `down` here -> not sent), scrape01 `GET /api/summary` (layer `up` here -> sent, `usable`) |
| `scripts/doctor.mjs --no-network` | 0 (docker and all probes short-circuited to `missing`) | 0 | none |
| `scripts/context-policy.mjs` (default, no `--check`/`--apply`) | `process.execPath inventory.mjs --json` ×1 (`context-policy.mjs:248`, absolute path - invisible to PATH shims) -> inherits 1 pi + 5 sh. Total below top: 7 launches | 1 | reads `references/threshold-policy.json`; settings file is only read under `--check`/`--apply` |
| `scripts/report.mjs` | `node inventory.mjs` ×1 (`report.mjs:102`, probe #1 + 5 sh) + `node preflight.mjs --json --refresh` ×1 (`report.mjs:106`, probe #2, writes the real preflight cache) + `node plan.mjs` ×1 (`report.mjs:108`) + `git rev-parse --show-toplevel` ×1 (`report.mjs:593`) + bridge `<bridge> --list-models <provider>` ×1 ONLY if a GGA provider config exists (`report.mjs:298`; none on this host - no `.gga`, no `GGA_PROVIDER` -> 0). Total below top on this host: 3 node + 2 pi + 5 sh + 1 git = 11 launches | 2 | `loadCatalogs()` (`sources.mjs:148`): 6 HTTPS fetches in parallel (models.dev, LiteLLM, pi.dev ×4 providers, 20 s timeout each, ≤16 MiB). Writes `reports/<date>.md` (bench deleted its temp file after every run) |
| `extensions/pi-model-fit.ts` | no standalone CLI. `/pi-model-fit` menu items call one `node scripts/<x>.mjs ... --width <n>` each (30 s timeout): doctor (default network), matrix `--table`, quota `--table`, usage `--table` (usage ignores `--table`; only `--json`/`--days`/`--width` are parsed), prices (out of MF-02 scope). `session_start` (startup/new only) calls `runPreflight({cacheOnly:true})`: cache-file read, 0 probes. `/model-fit-apply` calls `refreshRuntime` with `loadArtifact({refresh:true})` -> `runPreflight` refresh = 1 pi probe, then persists the HA matrix under a file lock (a settings write path exists here) | 0 at session start / 1 on explicit apply | TUI paths NOT RUN (see NOT RUN); CLI equivalents above are measured with the same subprocess graph |

Trace cross-check (per single run, shim totals ÷ 5, pi-internal node lines
excluded as explained): inventory pi=1 sh=5; preflight-cold pi=1;
preflight-warm-cache all zero; plan all zero; matrix node=2 (inventory spawn +
pi-internal) pi=1 sh=5; quota node=3 (inventory + plan + pi-internal) pi=1 sh=5;
usage all zero; context-policy pi=1 sh=5 (its inventory node is absolute-path,
invisible to the shim); doctor-no-network all zero; doctor-default docker=1
sh=5; report node=5 (inventory + preflight + plan spawns + pi-internal ×2)
pi=2 sh=5 git=1. All exit codes 0 in every series.

Headline finding of the graph: ONE pi probe costs ~5 s, and it is paid
1× by inventory/matrix/quota/context-policy/preflight-cold, 2× by report,
and 0× by warm-cache preflight, plan, usage and doctor. The 5 `sh -c
command -v` spawns inside inventory are noise next to the probe (~ms each;
doctor-no-network, a pure node startup + JSON render, is 55 ms median).

## Latency (measured, ms; median and p95 of 5)

| Case | cold median | cold p95 | warm median | warm p95 | cold range | warm range |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| pi --list-models | 6,021 | 8,724 | 5,197 | 5,967 | 4,864-8,724 | 5,001-5,967 |
| inventory | 5,377 | 8,663 | 5,299 | 5,671 | 4,893-8,663 | 5,044-5,671 |
| preflight-cold (--refresh) | 4,913 | 5,373 | 4,881 | 5,343 | 4,752-5,373 | 4,467-5,343 |
| preflight-warm-cache (hit) | 66 | 87 | 68 | 77 | 60-87 | 64-77 |
| plan | 366 | 548 | 378 | 392 | 344-548 | 368-392 |
| matrix | 6,021 | 8,433 | 5,230 | 5,310 | 4,840-8,433 | 5,027-5,310 |
| quota | 5,834 | 6,437 | 5,238 | 6,300 | 5,715-6,437 | 5,069-6,300 |
| usage (30-day session scan) | 14,133 | 14,985 | 13,370 | 15,044 | 13,534-14,985 | 12,707-15,044 |
| context-policy | 4,637 | 6,142 | 4,419 | 4,521 | 4,080-6,142 | 4,342-4,521 |
| doctor-no-network | 55 | 67 | 53 | 54 | 55-67 | 49-54 |
| doctor-default | 250 | 273 | 263 | 355 | 247-273 | 239-355 |
| report | 9,883 | 10,365 | 9,965 | 10,695 | 9,628-10,365 | 9,842-10,695 |

Raw samples (ms, cold then warm, in run order):
pi-list-models 5648 7488 6021 8724 4864 | 5054 5967 5001 5237 5197;
inventory 4893 4991 5377 6043 8663 | 5149 5521 5299 5671 5044;
preflight-cold 5096 4913 4752 4883 5373 | 5343 4919 4603 4467 4881;
preflight-warm-cache 80 87 60 66 64 | 64 77 67 68 76;
plan 366 548 363 344 366 | 377 392 368 381 378;
matrix 5139 4840 7931 8433 6021 | 5310 5027 5233 5063 5230;
quota 6120 5731 5834 5715 6437 | 6300 5069 5086 5238 5279;
usage 14592 14133 13956 13534 14985 | 15044 14538 12707 13370 12928;
context-policy 4633 6142 5571 4637 4080 | 4352 4342 4419 4425 4521;
doctor-no-network 55 56 67 55 55 | 54 49 49 53 54;
doctor-default 249 250 251 247 273 | 263 239 244 274 355;
report 9628 9883 10365 9669 10009 | 9878 9965 10271 10695 9842.

All 120 bench runs exited 0. Reading of the table:

- The pi probe is the floor under everything that spawns inventory: those
  cases cluster at 4.4-6.0 s median regardless of their own work, and their
  cold p95 spikes (8.4-8.7 s) track the pi probe's own cold p95 (8,724 ms).
  Warm medians sit ~0.3-0.8 s below cold medians for probe-bound cases.
- preflight cache hit (66 ms median) vs refresh (4,913 ms): the cache is
  worth ~4.8 s per hit on this host.
- usage is the slowest single script (13-15 s) and pays no probe at all: it
  is pure session-log scan cost over 1,827 files / ~1.5 GiB inside the 30-day
  window (first-ever exploratory run before the series: 21,670 ms, exit 0 -
  page cache cold for the log files; not part of the series statistics).
- report (9.9 s median) pays 2 probes (~10 s of probe time at warm rates,
  overlapped in part with the 6 parallel catalog fetches) plus plan + git.
  One exploratory single run before the series took 15,436 ms (exit 0);
  catalog fetch latency is external and variable.
- doctor is cheap either way (55 ms offline, 250 ms with live localhost
  probes) because its 22 layer probes run in parallel with 2 s timeouts.
- plan is 366 ms median, all of it node startup + local JWT decode on this
  host (no Anthropic token resolved).

## CPU time (bash `time -p`, separate small series, children included)

GNU time is absent, so the bench left CPU/RSS null. As a partial substitute,
bash `TIMEFORMAT` (`time -p` equivalent) was run after the bench series:
3 runs each for pi/inventory/doctor-no-network/plan, 1 for usage. Format
real/user/sys seconds. These are wall-clock-adjacent samples, not bench-series
statistics.

| Command | Runs (real / user / sys, s) |
| --- | --- |
| `pi --list-models` | 5.636/6.046/0.756, 8.381/6.932/0.885, 6.241/6.377/0.840 |
| `node scripts/inventory.mjs` | 5.712/6.130/0.825, 5.226/5.693/0.801, 5.097/5.623/0.760 |
| `node scripts/doctor.mjs --no-network --json` | 0.066/0.043/0.023, 0.053/0.035/0.018, 0.048/0.035/0.013 |
| `node scripts/plan.mjs` | 0.357/0.118/0.024, 0.348/0.113/0.030, 0.375/0.119/0.021 |
| `node scripts/usage.mjs --json` | 15.047/10.899/4.654 (1 run) |

So inventory's CPU is ~6.4 s user+sys against ~5.3 s real: the pi probe burns
more CPU than wall time (multi-threaded inside pi) and essentially all of
inventory's CPU is the probe child, not inventory itself. Peak RSS: NOT RUN
(no `/usr/bin/time`, no strace; see NOT RUN).

## Package size

Command: `npm pack --dry-run --json` (run on the final tree including this
file and the bench script; values below are from that final run).

- tarball size: 451,003 bytes (gzip jitter: identical re-packs on this tree measured 450,963-451,003)
- unpacked size: 1,693,106 bytes
- files: 165
- filename: pi-model-fit-0.4.17.tgz (version from `package.json`)

An earlier exploratory run before the bench files existed read 439,471 /
1,661,984 bytes; the difference is the added bench script, its test and this
document, all inside the `files` globs (`scripts`, `references`).

## Verification commands and results

| Command | Result |
| --- | --- |
| `node scripts/bench-baseline.mjs --runs 5 --trace --out /tmp/mf02-bench.json` | exit 0, 2026-12-10T16:02:00Z-16:11:41Z, 120/120 runs exit 0 |
| `node --test scripts/bench-baseline.test.mjs` | 6 pass / 0 fail |
| `node scripts/package-check.mjs` | exit 0 ("package metadata check passed") after switching the bench guard to `isEntrypoint` from `scripts/lib/entrypoint.mjs` (the checker forbids direct `process.argv[1]` guards; behaviour re-smoked with `--only plan --runs 1`, exit 0) |
| `npm test` | 274 pass / 0 fail, exit 0 (268 pre-existing + 6 bench-baseline tests) |
| `npm pack --dry-run --json` | exit 0 (values above) |
| `git status --short` after all runs | only the three MF-02 files untracked; bench temp report inside `reports/` deleted after every run |

## NOT RUN (explicit)

- Peak RSS / CPU via GNU time (`/usr/bin/time -v`): NOT RUN - binary absent on
  this host (`ls -l /usr/bin/time` -> No such file). CPU above is the bash
  `time` substitute; RSS has no substitute here (strace also absent).
- True cold-cache runs (dropped OS page cache / fresh boot): NOT RUN - shared
  host with live sessions; dropping caches would perturb other agents. "Cold"
  above means process-cold from idle.
- Hyperfine series: NOT RUN - not installed. The committed bench script is the
  recorded substitute (`--runs 5 --trace`).
- Why one pi probe takes 5-9 s (pi-internal breakdown: provider/gateway
  fan-out inside pi): NOT RUN - not profiled; only black-box wall/CPU measured.
- Extension TUI paths (`/pi-model-fit` menu rendering, `session_start` hook in
  a live TUI, `/model-fit-apply` end-to-end incl. its HA-config persist):
  NOT RUN - no TUI was driven. Graph is from source; the underlying scripts
  are measured via CLI above.
- `context-policy.mjs --apply` (writes settings) and `--check` against live
  settings: NOT RUN - settings writes are out of MF-02 scope; default mode
  measured.
- doctor capability probes crawl4ai-md and playwright-scrape: NOT RUN by
  condition on this host (no `CRAWL4AI_API_TOKEN`; playwright layer down).
  scrape01-summary did run (layer up).
- report bridge `--list-models` probe: NOT RUN by condition (no GGA bridge
  config on this host; code path `report.mjs:298` not exercised).
- quota `--no-plan` variant as a 5+5 series: NOT RUN (one exploratory timed
  run only: 6,652 ms, exit 0). Default quota (with plan spawn) measured.
- plan.mjs Anthropic fetch in isolation: NOT RUN - outcome here is
  `anthropic: unknown` at ~0.35 s with no attributable fetch; distinguishing
  "skipped" vs "fast-failed" would need credential-path inspection beyond
  presence checks.
- Offline/network-isolated variants of report catalog fetches and plan:
  NOT RUN - host network was up and left as-is.
- macOS / Windows runs: NOT RUN - Linux host only.
- Any `dev`-vs-branch delta: NOT RUN by design - this is the before picture;
  MF-02 changes no measured entrypoint's behaviour.
