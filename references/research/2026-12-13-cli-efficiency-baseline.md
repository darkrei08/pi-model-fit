# OI-12 (#258) - CLI efficiency baseline, measured before optimizing (2026-12-13)

Measurement-only delivery for ticket #258 (parent map #261), against `dev`
baseline `75d9cfb`. Sibling tickets #256/#257 run in parallel on disjoint
files; their surfaces were not touched. No production code changed: the only
code change is four recorded cases in the existing harness
(`scripts/bench-baseline.mjs` `buildCases` + its test), so this baseline is
re-runnable from committed definitions. **Decision preserved: stay on Node.**
No optimization landed; every candidate is dropped explicitly below with its
measured ceiling.

Pain header (verbatim): "Startup latency, inventory acquisition, snapshot
reuse, subprocess fan-out and package size are unmeasured end-to-end for the
installed artifact; cosmetic commands are out of scope."

## Environment (recorded at measure time)

| Item | Measured value |
| --- | --- |
| Host | `herdr`, Linux 7.0.14-30-pve x86_64 (`uname -a`), Proxmox guest |
| CPU | AMD Ryzen 7 5825U with Radeon Graphics, 16 threads (`nproc` / `lscpu`) |
| RAM | 37 GiB host (`free -h`); shared host, other live Pi sessions present |
| Node / npm | node v22.23.4, npm 12.2.3 |
| Package | `pi-model-fit` 0.7.1 (`package.json`), bin `model-fit` -> `scripts/model-fit.mjs` |
| Load caveat | `uptime` during the series: load average 13.2 (1 min) to ~50 (15 min). Absolute values on this shared host can drift ~2x under load (MF-14 note); the fast trio was therefore re-measured interleaved (below) |
| hyperfine / GNU time | NOT INSTALLED (`command -v hyperfine` empty; `ls /usr/bin/time` -> No such file) -> wall-clock harness only, peak RSS NOT RUN |

Prior scout note (unverified, re-measured here): `--version` ~90-99 ms,
`--help` ~94-114 ms.

## Method (exact)

Cases are the recorded table in `scripts/bench-baseline.mjs`
(`buildCases`, ids `model-fit-version`, `model-fit-help`, `model-fit-status`,
`model-fit-fit-select`, plus the pre-existing `inventory`). A throwaway
driver in `/tmp` imported that table and `summarize()` from the committed
harness and ran, per case, fresh child processes via
`spawnSync(argv[0], argv.slice(1), {cwd: <worktree>, timeout: 180_000})`,
timing with `performance.now()`:

- 2 warmup runs per case, discarded.
- 20 retained runs per case; median and p95 (nearest-rank, the harness
  `percentile95`) reported. All retained runs exit 0 for every case.
- Probe-bearing cases ran first (`inventory`, then `fit select`): each run
  refreshes the real preflight cache file, so the later `status` series ran
  inside the 15 min TTL on a cache hit (verified in output:
  `cache=hit path=/root/.cache/pi-model-fit/preflight.json`).
- The three fast cases were then re-measured interleaved round-robin
  (20 rounds x 3 commands, rotated order, MF-14 protocol) after the first
  sequential pass showed load drift: sequential `--version` median was
  212 ms (it ran immediately after the probe-heavy series), interleaved
  83 ms. The interleaved series is the primary number for the fast trio;
  the sequential series is kept in the appendix for transparency.

Exact argv per case (from `buildCases`):

```
node scripts/inventory.mjs
node scripts/model-fit.mjs fit select --billing subscription --json
node scripts/model-fit.mjs --version
node scripts/model-fit.mjs --help
node scripts/model-fit.mjs status
```

`fit select` was measured read-only (no `--apply`); it writes no routing
state. Exit code 0 on all 20 retained runs (selection verdict
`status=unknown` is a completed decision, not a failure).

## Results (warm, median + p95, n = 20 retained per case)

Measured 2026-12-13, ~21:55-22:02 UTC, same host/worktree throughout.

| Command (case id) | Median ms | p95 ms | Min-max ms | n | Exit codes | Stdout bytes |
| --- | ---: | ---: | --- | ---: | --- | ---: |
| `model-fit --version` | 83 | 147 | 68-147 | 20 | all 0 | 16 |
| `model-fit --help` | 80.5 | 141 | 75-169 | 20 | all 0 | 992 |
| `model-fit status` (default view, cache hit) | 96.5 | 135 | 83-155 | 20 | all 0 | 207 |
| `node scripts/inventory.mjs` (inventory acquisition) | 8,377 | 10,726 | 7,500-12,571 | 20 | all 0 | 60,600 |
| `model-fit fit select --billing subscription --json` | 16,173 | 17,203 | 11,187-17,915 | 20 | all 0 | 85,429 |

Reading:

- Startup floor: `--version` / `--help` / `status` all sit at 80-97 ms
  median. That floor is Node process start plus the static import graph of
  `scripts/model-fit.mjs` -> `scripts/lib/command-registry.mjs` (71,465 B)
  and its library imports; the commands' own work is single-digit ms.
  Scout note re-measured: `--version` 83 ms median confirms the prior
  ~90-99 ms estimate (interleaved protocol, loaded host).
- Inventory acquisition is separable and is measured directly:
  `scripts/inventory.mjs` at 8,377 ms median is one acquisition =
  one `pi --list-models` probe (MF-02 measured that probe alone at
  5,197-6,021 ms median on 2026-12-10; the delta is host load growth).
  The non-probe remainder (file reads + 5 harness lookups + render) is
  bounded by the pure-Node cases above at ~0.1 s.
- `fit select` (16,173 ms) is almost exactly two inventory acquisitions:
  it spawns `matrix.mjs --json` and `quota.mjs --json` once each, and each
  child acquires inventory with one fresh probe (trace below). Its own
  selection logic is negligible next to the probes.
- Snapshot reuse is already the dominant saving in the product and is
  measured here end-to-end: warm `status` on a fresh preflight cache hit
  costs 96.5 ms median vs 8,377 ms for a refreshing acquisition - the
  cache is worth ~8.3 s per hit on this host today (MF-02 measured
  ~4.8 s on 2026-12-10; the probe has gotten slower under current load).

## Subprocess fan-out (one traced run each, PATH shims)

Method: `scripts/bench-baseline.mjs` `--trace` shim mechanism
(`makeShims`/`countTrace`, exported): temp PATH dir with `node`, `pi`,
`sh`, `docker`, `git` shims logging `name args`, forwarding to the real
binary. Caveats as in MF-02: spawns via absolute `process.execPath` bypass
the `node` shim, and each `pi` probe logs one extra `node .../.bin/pi`
line (pi's own launcher re-exec, not a script spawn).

| Entrypoint | Shim counts (1 run) | Interpretation |
| --- | --- | --- |
| `model-fit fit select --billing subscription --json` | pi=2, sh=15, git=2, node=2 | 2 probes: matrix child inventory + quota child inventory. 15 `sh -c command -v <harness>` = 5 harness lookups per inventory build x 3 builds (the third build is the in-process snapshot reuse in the registry, cache hit, no probe). git=2 from pin derivation (`rev-parse --show-toplevel`, `--git-common-dir`). node=2 is pi's launcher re-exec, one per probe |
| `model-fit status` (default, cache hit) | sh=5 | No probe, no delegate spawn: in-process snapshot read + 5 harness lookups in `buildInventory` |

All other spawns in `fit select` (top-level -> matrix/quota children) use
absolute `process.execPath` and are invisible to the shim; they are counted
from source (`command-registry.mjs`: matrix spawned once, quota spawned
once). Total process launches for `fit select` below the top level:
2 node children + 2 pi (+2 pi re-exec) + 15 sh + 2 git.

## Package size

Command: `npm pack --dry-run --json` on the measured tree (values updated
for the final tree including this document; re-pack jitter is a few bytes).

- tarball size: 803,585 bytes (gzip size jitters by a few bytes on re-pack)
- unpacked size: 2,986,084 bytes
- files: 238
- filename: pi-model-fit-0.7.1.tgz

Context: MF-02 (2026-12-10, v0.4.17) measured 451,003 B / 165 files.
Growth is feature surface since then, declared via `files[]` in
`package.json`; no size gate is quantified anywhere in repo evidence
(MF-14's rule has no package-size term), so no size optimization is
justified or attempted here (see dropped list).

## Threshold evidence (MF-14, the established gate)

From `references/research/2026-12-10-node-go-rust-benchmark.md`
("Decision rule application (predeclared in the ticket, applied exactly)"):

> Rule: a native arm (one of Go/Rust) is warranted ONLY IF it beats optimized
> Node (Arm B) by >=3x median on >=2 of W2-W6, AND absolute saving on the
> combined representative path (W1+W2+W6) >= 500 ms, AND
> binary+toolchain distribution cost is documented. Otherwise: stay Node.

Measured application there: optimized-Node combined path 165.0 ms
(W1 startup 41.3 + W2 78.8 + W6 44.9); Go saving 105.7 ms, Rust saving
142.7 ms, both FAIL the 500 ms gate. "Even a zero-cost native binary saves
at most 165.0 ms on this path, so the 500 ms condition is unreachable at
the measured fixture scale for any implementation."

Applied to today's numbers:

- Startup-shaped work (`--version`, `--help`, `status`): total command
  time is 80-97 ms median. A native binary (MF-14 W1: 2.4-3.9 ms startup)
  saves at most ~80 ms on any of them - 6x below the 500 ms gate, and
  cosmetic commands are out of scope per the pain header anyway.
- Probe-shaped work (`inventory` 8,377 ms, `fit select` 16,173 ms): the
  cost is the external `pi --list-models` subprocess plus, for
  `fit select`, a second identical probe. No implementation language
  removes another process's probe time. The Node-side startup inside
  `fit select` is at most ~3 process starts x ~83 ms = ~250 ms, also
  below the 500 ms gate even if eliminated entirely.
- No measured quantity exceeds the MF-14 threshold. **Stay Node stands;
  no Rust/Go rewrite is warranted, and none was attempted.**

## Optimizations: landed / dropped

Landed: none (measurement-only delivery, the expected outcome when nothing
exceeds the threshold).

| Candidate | Measured ceiling (before) | Disposition |
| --- | --- | --- |
| Go/Rust rewrite of CLI startup | <= ~80 ms on `--version`/`--help`/`status`; MF-14 gate 500 ms unreachable (165 ms ceiling there, 106-143 ms measured savings) | DROPPED - threshold not met; distribution cost (3.0-4.6 MB per-platform binary + toolchain) buys nothing the gate can see |
| Lazy-load the command registry for `--version`/`--help` (static imports in `model-fit.mjs` pull the full registry graph) | Bounded by the whole 80-83 ms startup; `--help` is cosmetic (out of scope) | DROPPED - saving << 500 ms gate, cosmetic surface, and `model-fit.mjs`/`command-registry.mjs` are outside this ticket's allowed files. No before/after attempted |
| Deduplicate the 2 probes inside `fit select` (share one inventory acquisition across the matrix and quota delegates instead of one probe each) | One acquisition = 8,377 ms median of the 16,173 ms total (~half), per the trace (pi=2) | DROPPED in #258, recorded as a follow-up candidate: the implementation surface (`scripts/lib/command-registry.mjs`, `matrix.mjs`, `quota.mjs`) is outside this ticket's allowed files, and delegate semantics/output must stay identical. Needs its own ticket with before/after numbers; this document supplies the before |
| Cut the 5-per-build `sh -c command -v` harness lookups (15 spawns in `fit select`, 5 in `status`) | Each spawn is ms-scale next to an 8.4 s probe; `status` total is 96.5 ms including all 5 | DROPPED - unmeasured micro-cost, no evidence it can approach any threshold; optimizing without before/after numbers is explicitly out of scope |
| Trim tarball (`files[]` in `package.json`) | 803,585 B tarball; no quantified size threshold exists in repo evidence | DROPPED - no gate to optimize against; `package.json` is outside allowed files |
| Snapshot reuse | Already landed pre-#258 (MF-03 single-flight + preflight file cache): measured here as 96.5 ms cache-hit `status` vs 8,377 ms refreshing acquisition, and 3 inventory builds / 2 probes inside `fit select` | No new reuse code; numbers above are the before/after evidence for the existing mechanism |

## Verification (this tree)

| Command | Result |
| --- | --- |
| `node /tmp/oi12-bench.mjs` (scratch driver importing `buildCases`/`summarize`; 2 warmups discarded + 20 retained per case) | exit 0; table above; 100/100 retained runs exit 0 |
| `node /tmp/oi12-interleaved.mjs` (scratch; fast trio, 20 rounds each) | exit 0; `--version` 83/147, `--help` 80.5/141, `status` 96.5/135 median/p95 |
| `node /tmp/oi12-trace.mjs` (scratch; PATH-shim fan-out, 1 run each) | exit 0; counts in fan-out table |
| `node --test scripts/bench-baseline.test.mjs` | 7 pass / 0 fail (incl. the new #258 case-table test) |
| `npm run package:check` | exit 0 ("package metadata check passed") |
| `npm pack --dry-run --json` | exit 0; size above |

## NOT RUN (explicit)

- Rust/Go rewrites or prototypes: NOT RUN - MF-14 gate fails on measured
  ceilings (above); re-prototyping would not change the arithmetic.
- Any optimization before/after pair: NOT RUN - nothing landed; candidates
  dropped with ceilings, one (`fit select` probe dedup) recorded for its
  own ticket.
- `fit select --apply` path: NOT RUN - performs routing writes; read-only
  selection measured instead.
- `status --view quota|routes|candidates|usage` series: NOT RUN - the
  default view is the ticket's `status` surface; views delegate to
  separately-baselined scripts (MF-02).
- Cold-cache / dropped-page-cache runs: NOT RUN - shared host; "warm"
  means process-warm after discarded warmups, page cache intact (MF-02
  protocol honesty preserved).
- Peak RSS / CPU time: NOT RUN - `/usr/bin/time` absent on this host.
- Live TUI paths (extension menu rendering): NOT RUN - no TUI driven;
  extension menu items delegate to the same scripts measured here (MF-02
  graph). Cosmetic surfaces are out of scope per the pain header.
- macOS / Windows runs: NOT RUN - Linux host only.
- Quota-snapshot network acquisition isolated from the probes: NOT RUN -
  not separable in `fit select` timing without instrumentation changes
  outside allowed files; the 2 probes fully account for its wall time
  within noise (2 x 8,377 ms ~= 16,754 ms vs 16,173 ms measured).

## Appendix: raw retained samples (ms, run order)

Primary series (fast trio = interleaved):

```
model-fit-version (interleaved)   84 93 81 76 74 101 147 110 82 80 84 75 75 68 73 92 75 99 147 112
model-fit-help (interleaved)      80 76 78 76 75 141 122 124 84 82 82 78 79 78 76 81 77 169 121 106
model-fit-status (interleaved)    94 98 96 97 96 100 155 125 93 111 114 94 96 92 83 93 89 113 135 135
inventory (sequential)            8853 8663 8353 7500 10522 8986 8401 8729 7995 8775 12571 10726 7872 8156 7749 7719 7613 7725 7907 8597
fit-select (sequential)           11187 13173 13204 14334 16730 16408 17203 16498 16040 16897 16306 15954 15689 17018 17915 16684 15883 16314 12870 13690
```

Superseded sequential fast-trio pass (same host, minutes earlier, run
immediately after the probe-heavy series under load average up to ~50;
kept for transparency, not used as the primary baseline):

```
model-fit-version (sequential)    median 212, p95 305
model-fit-help (sequential)       median 157, p95 204
model-fit-status (sequential)     median 113.5, p95 148
```
