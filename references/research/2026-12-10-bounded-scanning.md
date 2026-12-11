# Ticket #53 (research) — Bounded scanning vs the explorer OOM on minified bundles (2026-12-10)

Question: can a bounded, source-faithful scanning strategy prevent the explorer
OOM (wide grep over a minified bundle, ~4 GiB heap), and which fast tools
(ripgrep/`rg`, `fd`, ast-grep) should be preferred?

**Verdict: yes — but the bound must be on output bytes, and the winner among
installed tools is ripgrep used in count/files/max-columns mode, not bare
`rg`/`grep`.** Measured on a deterministic 20 MiB single-line fixture: no
searcher blew its own heap even uncapped (peak RSS: rg 26.6 MiB, grep 41 MiB,
node 85 MiB), while uncapped output was always the full 20,971,520-byte line.
The OOM mechanism is downstream capture/replication of that line by the
explorer harness, not searcher RSS — so prevention is controlling what the
tool emits. Two popular "bounds" do **not** bound a single-line file:
`-m/--max-count` (per matching *line*, so all 1044 matches on the one line are
still emitted) and `rg --json` (one match event carrying the full 20 MiB
`lines.text`, emitted as 22,115,376 bytes — larger than the input).
`--max-filesize` guards directory scans only; an explicit file argument
bypasses it. `fdfind` (fd) was measured for filename discovery only.
ast-grep is not installed here and was **not** run; no preference for it is
evidenced by this benchmark.

Prototypes and raw results: `references/benchmarks/bounded-scan-2026-12-10/`
(repo-only evidence; excluded from the npm package by `files[]`
`!references/benchmarks/**`, verified below). No production code was changed,
nothing was installed.

## Tool inventory (measured)

```
command -v rg fd fdfind ast-grep sg grep node python3   (+ /usr/bin/time check)

rg        /usr/bin/rg            ripgrep 14.1.1 (+pcre2)
fd        (absent under this name)
fdfind    /usr/bin/fdfind        fdfind 10.2.0        (Debian/Ubuntu name for fd)
ast-grep  (absent)
/usr/bin/sg                     sg from util-linux 2.41.5   (NOT ast-grep)
/usr/bin/grep                   GNU grep 3.11
node      v22.23.4
python3   3.13.5
/usr/bin/time                   absent
```

## Fixture

`generate-fixture.mjs` (seeded LCG `0x2545f491`, same pattern as the native
benchmark generator) writes `fixtures/bundle.min.js`: exactly 20 MiB
(20,971,520 bytes incl. one trailing newline), exactly **1 line**, shaped like
minified JS (`!function(){"use strict";var v0=…,…}();`, 534,732 chunks before
the pad chunk). The needle `NEEDLE_TOKEN_9f27` is planted as a string value
every 512 chunks: **1044 occurrences**. SHA-256
`aba4f0c77d86812894d04c0107a42a8629301a1d6d8b7807edd3ae880d6a3298`, verified
stable across delete-and-regenerate reruns. The fixture is gitignored and
never committed (`fixtures/` in the bench `.gitignore`, confirmed with
`git check-ignore`).

## Method

Runner `run-bench.py` (Python stdlib only). Per arm: 1 warm-up + 5 measured
runs; reported wall time and peak RSS are medians of the 5. **Peak-RSS method**
(GNU time absent): each measured run executes in a fresh `--single`
invocation of the runner, which spawns exactly one child (or one two-stage
pipeline), then reports `resource.getrusage(RUSAGE_CHILDREN).ru_maxrss` (KiB,
Linux) for that child — for pipelines the max of the two stages. Stdout goes
to a temp file, never a pipe the runner buffers, so the runner itself cannot
be the memory problem being measured. Output bytes are the temp file size
(deterministic across the 5 runs). Pipeline arms also record the producer
exit. A separate one-shot probe set records exit behavior when `head` closes
the pipe early. Host: `herdr`, Linux 7.0.14-30-pve x86_64, 16 threads, shared
host (grep wall times varied between driver reruns; treat wall medians as
order-of-magnitude, output bytes and RSS as the load-bearing numbers).

## Results (recorded run; raw samples in `results.json`)

| Arm | Output bytes | Exit | Median wall ms | Median peak RSS KiB |
| --- | ---: | ---: | ---: | ---: |
| `fdfind --type f . fixtures --max-results 100` | 230 | 0 | 12.86 | 13920 |
| `rg -F NEEDLE file` (bare line) | 20971520 | 0 | 28.71 | 26588 |
| `rg -F -o NEEDLE file` | 18792 | 0 | 12.64 | 26716 |
| `rg -F -c NEEDLE file` | 2 | 0 | 10.41 | 26560 |
| `rg -F --count-matches NEEDLE file` | 5 | 0 | 12.77 | 26508 |
| `rg -F -o -m 5 NEEDLE file` | 18792 | 0 | 11.37 | 26744 |
| `rg -F --max-columns 120 --max-columns-preview NEEDLE file` | 152 | 0 | 11.25 | 26636 |
| `rg --json -F -o -m 5 NEEDLE file` | 22115376 | 0 | 115.03 | 26560 |
| `rg -F --max-filesize 1M NEEDLE file` (explicit file) | 20971520 | 0 | 28.69 | 26652 |
| `rg -F --max-filesize 1M NEEDLE fixtures/` (dir scan) | 0 | 1 | 13.83 | 13916 |
| `rg -F -l NEEDLE file` | 230 | 0 | 9.70 | 26704 |
| `grep -F NEEDLE file` (bare line) | 20971520 | 0 | 170.43 | 40956 |
| `grep -F -o NEEDLE file` | 18792 | 0 | 113.14 | 40896 |
| `grep -F -c NEEDLE file` | 2 | 0 | 97.74 | 40972 |
| `grep -F -o -m 5 NEEDLE file` | 18792 | 0 | 116.97 | 41028 |
| node `readFileSync` + count only (control) | 5 | 0 | 181.38 | 83044 |
| node `readFileSync` + print whole file (control) | 20971520 | 0 | 248.63 | 84904 |
| `rg -F NEEDLE file \| head -c 4096` | 4096 | 0 (producer 1) | 10.11 | 26620 |
| `grep -F NEEDLE file \| head -c 4096` | 4096 | 0 (producer −13) | 121.08 | 40940 |
| `rg -F -o NEEDLE file \| head -n 5` | 90 | 0 (producer 0) | 10.26 | 26636 |
| `grep -F -o NEEDLE file \| head -n 5` | 90 | 0 (producer −13) | 100.11 | 41076 |

Truncation probes (producer exit when downstream `head` closes early;
`head` exit always 0): `rg` line → producer 1; `grep` line → producer −13
(SIGPIPE; 141 in shell); `rg -o | head -c 64` → producer 1; `grep -o |
head -c 64` → producer −13. Note the ambiguity: rg under a truncated pipe
exits 1, the same code as "no match", so a pipeline consumer must not read
truncation as absence. (`rg -o | head -n 5` recorded producer 0 because the
full 18,792-byte `-o` output fits a pipe buffer before `head` closes it —
timing-dependent, not a guarantee.)

Semantics that decide the strategy, all measured above:

- **No searcher heap blowup.** Uncapped rg/grep peak RSS (26.6 / 41 MiB) is
  the same as their bounded modes. The ~4 GiB explorer heap cannot be the
  searcher process; it is the captured 20 MiB line replicated/escaped in the
  harness. Bounded *output* is the whole fix at the tool layer.
- **`-m/--max-count` does not bound a long line.** Both rg and grep stop after
  5 matching *lines*; the fixture has 1 matching line holding 1044 matches,
  so `-o -m 5` still emitted all 18,792 bytes. Never present `-m` as a bound
  for minified/single-line files.
- **`rg -c` counts lines (1); `--count-matches` counts matches (1044).**
  For occurrence reconnaissance on bundles use `--count-matches`.
- **`rg --max-columns 120 --max-columns-preview` truly bounds line display:**
  152 bytes. This is the only rg flag here that bounds a matching *line*.
- **`rg --json` is anti-bounded on long lines:** with `-o` it emits one match
  event per line whose `lines.text` is the full 20 MiB line (22,115,376 bytes
  escaped, slowest arm). Do not feed `--json` output from unbounded lines to
  an explorer.
- **`--max-filesize` guards directory scans, not explicit files:** on
  `fixtures/` the 20 MiB file is skipped (exit 1, 0 bytes, RSS halved); as an
  explicit file argument it is searched normally (full line out).
- **`head` pipes hard-cap bytes** at every size tested, with the producer-exit
  caveats above.
- **Node control:** `readFileSync` alone is not the blowup (count-only:
  5 bytes out, 83 MiB RSS dominated by node startup); printing the content
  reproduces the 20 MiB output. Node is safe only when it counts or slices.

## Constraints verdict

| Tool | Bounded output support (measured) | Tool-side heap blowup | Read-only explorer safety |
| --- | --- | --- | --- |
| ripgrep 14.1.1 | Strong: `-c`, `--count-matches`, `-l`, `-o`, `--max-columns/-preview`, dir `--max-filesize`, `head` pipes. Traps: `-m` per-line, `--json` expands long lines, `--max-filesize` bypassed by explicit file | None observed (26.6 MiB uncapped and bounded) | Preferred, in bounded modes only |
| GNU grep 3.11 | Partial: `-c`, `-o`, `head` pipes. No `--max-columns` equivalent; `-m` per-line trap identical | None observed (41 MiB; ~4–10x rg wall time) | Fallback when rg is absent; always `-c`/`-o`/`head`, never bare |
| fdfind 10.2.0 (fd) | Filename listing only (230 bytes here), `--max-results` accepted. No content search | None observed (13.9 MiB) | Safe for discovery; not a content-search substitute |
| ast-grep | **Not installed — NOT RUN.** `/usr/bin/sg` on this host is util-linux, not ast-grep | Unknown | No evidence either way; requires its own install + bench before any preference claim |
| node `readFileSync` | Only if the code counts/slices (5 bytes out measured); raw print is unbounded | None at 20 MiB (85 MiB incl. startup) | Safe only as count/window extractor, never as raw-line emitter |

## Recommendation: bounded scanning sequence for explorer agents

1. **Discover** files by name only: `fdfind --max-results N …` (or
   `rg --files | head`). Names are the only unbounded-by-content output a
   first step should accept, and even those get a results cap.
2. **Reconnoitre counts, not lines:** `rg --count-matches` (occurrences) or
   `rg -l` (which files) over the tree, with `--max-filesize` on the
   *directory* scan so oversized bundles are skipped, not read into a result.
   Treat a count of files/lines of 1 with a huge file size as the minified
   smell.
3. **Sample evidence bounded:** `rg --max-columns 120 --max-columns-preview`
   for line context, or `rg -o … | head -n N` for match samples (recording
   that a producer exit 1 under truncation is not "no match"). Never bare
   `rg`/`grep pattern file`, never `-m` alone on unknown line lengths, never
   `rg --json` on lines whose length was not bounded first.
4. **Extract windows, not lines,** when context around a match inside a
   minified bundle is needed (byte-offset/window extraction is a follow-up
   probe; the node count/print control here only proves the read itself is
   cheap and the emission is the hazard).
5. **Keep the harness cap as defence in depth:** tools can bound bytes, but
   pipe-buffer timing (producer exit 0 vs 1 above) means the explorer must
   still truncate/reject oversized tool results itself. The tool-layer
   strategy prevents the known blowup; it does not make the harness cap
   optional.

## Caveats and NOT RUN

- ast-grep: not installed, **NOT RUN** (and `sg` must not be mistaken for it).
  Any ast-grep preference needs a separate bench on an installed,
  version-pinned binary.
- Not tested: `rg --json` combined with `--max-columns`; `rg -b` byte-offset
  extraction; multi-file tree scans; the explorer harness's own heap
  (tool RSS ≠ harness capture, which is exactly the distinction this
  benchmark establishes); fd beyond a 1-file directory listing.
- One host, one fixture shape (single pathological line), one needle pattern.
  Output-byte conclusions are exact for this fixture; wall times are
  medians on a shared host and grep medians moved between driver reruns.
- `--max-filesize` and `-m` semantics are as measured on rg 14.1.1 /
  grep 3.11; re-verify flags against `--help` on other versions before
  relying on them.

## Verification (this change)

- Generator rerun determinism: delete fixture, regenerate, SHA-256 stable
  (`aba4f0c7…298`, above).
- `npm pack --dry-run --json`: no path under
  `references/benchmarks/bounded-scan-2026-12-10/` in the tarball listing
  (190 files; the bench generator/runner/results are excluded by
  `!references/benchmarks/**`). This research doc itself ships, like the
  other `references/research/` docs.
- `npm run package:check`: exit 0 (recorded in the ticket report with the
  commit hash).
