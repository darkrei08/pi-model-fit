# MF-14 (#137) - Node vs Go vs Rust measured benchmark (2026-12-10)

Decision benchmark for issue #137, measured against `dev` HEAD `511e92f`
("Merge pull request #156") in an isolated worktree of `darkrei08/pi-model-fit`.
Prototypes and runner live in `references/benchmarks/native-2026-12-10/`
(repo-only evidence; excluded from the npm package by `files[]`
`!references/benchmarks/**`, verified below). No production code was changed.

**Decision: stay on Node.** Under the rule predeclared in the ticket, neither
native arm qualifies: both beat optimized Node by >=3x median on at least two
of W2-W6, but neither saves >=500 ms on the combined representative path
(W1+W2+W6), because the whole optimized-Node path measures only 165.0 ms. The
dominant production cost is elsewhere: one `pi --list-models` probe costs ~5 s (MF-02)
and no implementation language changes that. Rule math in full below.

## Toolchain inventory (Step 0, measured)

```
command -v go rustc cargo node
/usr/bin/go
/root/.cargo/bin/rustc
/root/.cargo/bin/cargo
/root/.nvm/versions/node/v22.23.4/bin/node

go version        go1.24.4 linux/amd64
rustc --version   rustc 1.100.1 (20ddd0171 2026-11-25)
cargo --version   cargo 1.100.1 (3acc79c0c 2026-11-05)
node --version    v22.23.4
```

All three toolchains present, so all three arms ran. Nothing was installed.

## Environment

| Item | Measured value |
| --- | --- |
| Host | `herdr`, Linux 7.0.14-30-pve x86_64 (`uname -a`), Proxmox guest |
| CPU | AMD Ryzen 7 5825U with Radeon Graphics, 16 threads (`nproc`, `/proc/cpuinfo`) |
| RAM | 37 GiB host (`free -h`); shared host with other live Pi sessions, load varies |
| Node / Go / Rust | v22.23.4 / go1.24.4 / rustc 1.100.1 (above) |

## Method

Arms:

- **A - existing production Node**: not re-measured in full; MF-02 numbers cited
  below, plus two cheap re-runs done here for context.
- **B - optimized Node**: new minimal `node/bench.mjs` (Node stdlib only, no
  production imports), written to the same CLI contract as the native arms.
- **C - Go**: `go/main.go`, stdlib only (`encoding/json`), built by file:
  `go build -o go/bench-go go/main.go`.
- **D - Rust**: `rust/main.rs`, std only, single file, no Cargo dependencies:
  `rustc -O -o rust/bench-rust rust/main.rs`. Rust std has no JSON parser, so
  the Rust arm extracts fields with a small scanner over the fixed fixture
  format. That hand-rolled parsing is part of the real native-arm cost and is
  counted as such.

CLI contract (identical for every arm): `bench <W1|...|W6>` prints one JSON
line `{workload, ...}` plus a trailing `rssKiB` self-report field. The runner
(`run.mjs`) strips `rssKiB`, then asserts the parsed JSON is identical across
arms per workload. **Correctness gate: PASS** on the recorded run (all six
workloads, all three arms exit 0 with identical results).

Workloads (identical generated inputs for every arm):

| ID | Workload | Input | Runs |
| --- | --- | --- | --- |
| W1 | startup: print fixed help+version JSON, exit 0 | none | 100 |
| W2 | JSONL scan: sum `usage.input/output` over message entries | `session.jsonl`, 10,000 lines (9,500 message entries, 500 non-message lines) | 30 |
| W3 | group-by provider/model sums+counts, sorted | same fixture | 30 |
| W4 | normalize `--list-models` table, print count + first/last route | `models.txt`, 128 rows | 30 |
| W5 | filter generated model rows: provider=anthropic, context>=256000 | `models-rows.jsonl`, 10,000 rows (1,032 match) | 30 |
| W6 | render 128-row table, fixed widths, each line truncated to 80 cols, FNV-1a checksum of joined output | `models.txt` records | 30 |

Timing protocol: fresh child process per run; first run of each series is a
warm-up and is discarded; arms are interleaved round-robin per workload with
the arm order rotated by run index, so drift cancels across arms. Reported per
arm/workload: median and p95 wall ms of the retained runs.

Peak RSS is self-reported per arm (GNU time is absent on this host, as in
MF-02): Node `process.memoryUsage().rss` at exit; Go `runtime.ReadMemStats().Sys`;
Rust `VmHWM` from `/proc/self/status` (kernel peak RSS). Methods differ, so RSS
comparisons are indicative, not exact. Table shows median RSS across runs.

Fixtures are generated deterministically by `generate-fixtures.mjs` (seeded
LCG, high bits only - low-bit modulo of this LCG is correlated and initially
skewed the generated context/provider distributions; fixed before measuring).
Generated files are not committed (see bench `.gitignore`); regeneration was
verified bit-identical:

```
32ed00ff9288aa27540790b4dbb674500f38f04eb5d27513360fbdd1d88f499e  fixtures/models-rows.jsonl   (634,360 B)
f70dd7aedc8ac4f36a9e1d951fef546d4ca2c5a834d80a0dced95202a48b22b6  fixtures/models.txt          (10,412 B)
04e35351e9c87e39d4bfde3db45778f9232eacde35aefbb308000c9eb919db23  fixtures/session.jsonl        (2,194,869 B)
```

## Results (this run, `results.json` committed next to the prototypes)

Median / p95 wall ms. W1: 100 runs retained; W2-W6: 30 retained.

| Workload | Node median | Node p95 | Go median | Go p95 | Rust median | Rust p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| W1 startup | 41.3 | 53.5 | 3.3 | 4.4 | 2.4 | 3.3 |
| W2 JSONL scan | 78.8 | 97.1 | 52.1 | 68.5 | 17.2 | 22.6 |
| W3 aggregation | 78.1 | 85.5 | 49.6 | 62.1 | 17.3 | 24.0 |
| W4 normalization | 41.3 | 60.5 | 3.6 | 5.5 | 2.7 | 4.2 |
| W5 filter | 53.7 | 68.5 | 21.5 | 30.8 | 7.7 | 11.0 |
| W6 render | 44.9 | 51.6 | 3.9 | 4.6 | 2.7 | 3.4 |

Median self-reported RSS (KiB) and artifact size:

| Arm | W1 | W2 | W3 | W4 | W5 | W6 | Artifact |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Node (B) | 45,146 | 58,246 | 58,866 | 45,324 | 52,840 | 47,276 | `bench.mjs` 3,522 B |
| Go (C) | 6,231 | 11,479 | 11,479 | 6,487 | 10,903 | 6,487 | `bench-go` 3,042,004 B |
| Rust (D) | 2,032 | 6,594 | 6,568 | 2,102 | 3,526 | 2,124 | `bench-rust` 4,552,168 B |

Build time (1 timed run each; Go warm-cache rebuild is a fully cached no-op,
Rust `rustc -O` has no incremental cache for a single file):

| Arm | Cold first build | Warm rebuild |
| --- | ---: | ---: |
| Go (`go build`) | 5.222 s | 0.065 s (cached) |
| Rust (`rustc -O`) | 0.598 s | 0.532 s |
| Node | n/a (no build step) | n/a |

Reading of the table:

- Node startup dominates every Node workload: W1/W4/W6 sit at the ~41-45 ms
  floor (process start + `node:fs` read), and their actual work is a few ms.
  Go/Rust startup is 2.4-3.9 ms, so ratio wins on W4/W6 are startup wins on
  near-trivial work, not throughput wins.
- On the two workloads with real parsing work at this fixture scale (W2/W3,
  9,500 JSONL entries), Rust is 4.6x/4.5x faster than Node and Go only
  1.5x/1.6x. Rust does this with a hand-rolled scanner; Go pays for
  `encoding/json` into structs per line.
- Memory: native arms use 3-20x less RSS than Node. This is real but small in
  absolute terms (tens of MiB) and is not part of the predeclared rule.

## Arm A/B production context (MF-02, cited; cheap cases re-run here)

From `references/research/2026-12-10-performance-baseline.md` (MF-02, `dev`
HEAD `20be181`, same host class): `doctor-no-network` (pure Node startup + JSON
render, no probe) 55 ms median; `preflight-warm-cache` 66-68 ms; `plan`
366-378 ms; `usage` full session scan 13,370-14,133 ms median over 1,827 files
in the 30-day window; every probe-bearing entrypoint 4.4-6.0 s median, floored
by one `pi --list-models` probe at 5,197-6,021 ms. A full re-run of
`bench-baseline.mjs --runs 3` was NOT RUN here: at MF-02 medians it sums to
~325 s (>3 min ticket threshold). Two cheap cases were re-run for Arm B
context:

```
node scripts/bench-baseline.mjs --runs 3 --only doctor-no-network
# cold median 111 ms (samples 88 142 111), warm median 123 ms (136 110 123)
node scripts/bench-baseline.mjs --runs 3 --only plan
# cold median 391 ms (477 391 380), warm median 427 ms (427 412 451)
```

`plan` agrees with MF-02 (366/378 ms). `doctor-no-network` reads ~2x MF-02's
55 ms, consistent with heavier shared-host load during this run (multiple live
sessions); treat it as load-contaminated, directionally consistent: production
Node startup+render is tens of ms, three orders of magnitude below the probe
floor. Arm B agrees with Arm A on this point: optimized Node startup measured
here (W1 41.3 ms) is the same order as production (55-123 ms observed).

## Decision rule application (predeclared in the ticket, applied exactly)

Rule: a native arm (one of Go/Rust) is warranted ONLY IF it beats optimized
Node (Arm B) by >=3x median on >=2 of W2-W6, AND absolute saving on the
combined representative path (W1+W2+W6) >= 500 ms, AND binary+toolchain
distribution cost is documented. Otherwise: stay Node.

| Arm | >=3x workloads (of W2-W6) | Combined W1+W2+W6 median | Saving vs Node | 500 ms gate |
| --- | --- | ---: | ---: | --- |
| Go | W4 (11.5x), W6 (11.5x) - 2 workloads, pass | 59.3 ms | 105.7 ms | **FAIL** |
| Rust | W2 (4.6x), W3 (4.5x), W4 (15.3x), W5 (7.0x), W6 (16.6x) - 5 workloads, pass | 22.3 ms | 142.7 ms | **FAIL** |

Node combined path: 41.3 + 78.8 + 44.9 = 165.0 ms. Even a zero-cost native
binary saves at most 165.0 ms on this path, so the 500 ms condition is
unreachable at the measured fixture scale for any implementation. Distribution
cost (documented, for completeness): either native arm adds a 3.0-4.6 MB
per-platform binary plus a toolchain (Go ~hundreds of MB installed, Rust via
rustup larger still) to a project whose package today ships only `.mjs`
sources and requires only Node >=22; CI would need cross-compile/signing
machinery that does not exist in this repo. That cost buys 106-143 ms on a
path whose production equivalent is floored by a ~5 s `pi` subprocess.

**Decision: stay on Node. No native component.**

Sensitivity note (does not change the decision under the predeclared rule):
the 500 ms gate fails because the representative fixture is small (10,000
entries, 2.2 MB). The one production Node component far above 500 ms is the
`usage` session-log scan (13-15 s over ~1,827 files / ~1.5 GiB, MF-02). A
native scanner re-measured at production scale is the only candidate that
could plausibly clear 500 ms absolute; that measurement was out of scope here
(W2 scale was predeclared) and would need its own ticket with the rule
re-declared for that workload before any native work is justified.

## Rejected alternatives

- **Go**: passes the ratio test only on W4/W6 (11.5x), both startup-dominated
  on trivial work; on real parsing (W2/W3) it is 1.5-1.6x, barely ahead of
  Node. Fails the 500 ms gate (105.7 ms). Rejected.
- **Rust**: fastest everywhere (4.5-16.6x on W2-W6) and lowest RSS, but its
  JSON handling is a hand-rolled scanner over the fixture format - production
  JSONL varies (nested fields, escaped strings, key order), so a production
  Rust arm means owning a parser or pulling a crate dependency, plus rustup
  toolchain distribution. Still fails the 500 ms gate (142.7 ms). Rejected
  under the rule; it is the only native candidate worth revisiting if the
  production-scale `usage` scan is ever re-scoped with a new predeclared rule.
- **Hybrid (native only for the scan)**: same distribution and parser costs as
  full Rust for one workload, and the 500 ms question remains unmeasured at
  production scale. Rejected for now; see sensitivity note.

## Risks and maintenance costs of staying / going native

- Staying Node: startup ~41 ms per invocation is paid on every script call,
  and nested spawns (`report` spawns 3 node scripts) multiply it; against a
  5 s probe floor this is <1% on probe paths and only matters on
  probe-free paths (`preflight` cache hit 66 ms, `doctor-no-network` 55 ms),
  where it already matches Arm A measurements.
- Going native (either): per-platform binaries (linux/darwin/windows x
  amd64/arm64) multiply release surface; the scanner/parser maintenance above;
  losing the single-`node>=22` install contract; and every future workload
  change must be implemented twice. None of this is repaid at current scale.
- Measurement risk: shared host with live sessions; medians are robust to it,
  p95s are load-sensitive (see the `doctor-no-network` re-run). Interleaving
  mitigates drift between arms; absolute values may shift by ~2x under load,
  ratios and the gate conclusion (165 ms ceiling vs 500 ms) do not.

## NOT RUN (explicit)

- Full `node scripts/bench-baseline.mjs --runs 3` re-run: NOT RUN - estimated
  ~325 s from MF-02 medians, over the ticket's 3-minute threshold. Two cheap
  cases re-run instead (above); remaining MF-02 numbers cited as Arm A.
- Production-scale (1,827-file / ~1.5 GiB) JSONL scan in Go/Rust: NOT RUN -
  out of predeclared W2 scope; see sensitivity note.
- macOS / Windows runs: NOT RUN - Linux host only.
- Hyperfine series: NOT RUN - not installed (MF-02 substitute: committed
  runners, here `run.mjs`).
- GNU-time peak RSS cross-check: NOT RUN - `/usr/bin/time` absent; RSS is
  self-reported per arm with methods stated above.
- Dropped-page-cache cold runs: NOT RUN - shared host; warm-up discarded
  instead, per protocol.

## Reproduction

```sh
cd references/benchmarks/native-2026-12-10
node generate-fixtures.mjs
go build -o go/bench-go go/main.go
rustc -O -o rust/bench-rust rust/main.rs
node run.mjs --out results.json
# raw per-run samples and stats land in results.json; gate prints PASS/FAIL

node scripts/bench-baseline.mjs --runs 3 --only doctor-no-network
node scripts/bench-baseline.mjs --runs 3 --only plan
npm test                    # 403 pass / 0 fail on this tree
npm run package:check       # exit 0
npm pack --dry-run --json   # no references/benchmarks/native-2026-12-10/** files listed
```

Verification on this tree: correctness gate PASS (identical parsed JSON across
arms per workload, `rssKiB` excluded); `npm test` 403 pass / 0 fail;
`npm run package:check` exit 0; `npm pack --dry-run --json` lists 188 files
with zero under `references/benchmarks/native-2026-12-10/`.
