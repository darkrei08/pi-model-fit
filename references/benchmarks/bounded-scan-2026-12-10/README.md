# Bounded-scan benchmark (ticket #53 research, repo-only evidence)

Measurement prototypes for the question whether a bounded, source-faithful
scanning strategy prevents the explorer OOM on wide grep / minified bundles.
Excluded from the published npm package (`package.json` `files[]` contains
`!references/benchmarks/**`); verified with `npm pack --dry-run`. The report is
`references/research/2026-12-10-bounded-scanning.md`.

## Layout

- `generate-fixture.mjs` — deterministic seeded generator for
  `fixtures/bundle.min.js` (exactly 20 MiB, single line, needle
  `NEEDLE_TOKEN_9f27` planted 1044 times). Fixtures are generated and
  gitignored, never committed.
- `run-bench.py` — stdlib-only driver + per-run `--single` mode. Peak RSS via
  `resource.getrusage(RUSAGE_CHILDREN)` in a fresh process per run (GNU
  `/usr/bin/time` is absent on the measured host); stdout is redirected to a
  temp file, never buffered by the runner.
- `results.json` — raw measured output of the recorded run.

## Build and run

```sh
cd references/benchmarks/bounded-scan-2026-12-10
node generate-fixture.mjs     # deterministic; sha256 stable across reruns
python3 run-bench.py          # 1 warm-up + 5 measured runs per arm -> results.json
```
