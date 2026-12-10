# MF-14 native benchmark prototypes (repo-only evidence)

Measurement prototypes for issue #137 (Node vs Go vs Rust decision). These files
are excluded from the published npm package (`package.json` `files[]` contains
`!references/benchmarks/**`); they are evidence, not shipped code. The decision
report is `references/research/2026-12-10-node-go-rust-benchmark.md`.

## Layout

- `generate-fixtures.mjs` — deterministic seeded fixture generator (one source
  of identical inputs for every arm). Fixtures are generated, not committed.
- `node/bench.mjs` — Node arm (stdlib only, no dependencies).
- `go/main.go` — Go arm (stdlib only; build by file, no module needed).
- `rust/main.rs` — Rust arm (std only, single file, no Cargo dependencies;
  std has no JSON parser, so field extraction is hand-rolled).
- `run.mjs` — correctness gate + interleaved measurement runner.
- `results.json` — raw measured output of the recorded run.

## Build and run

```sh
cd references/benchmarks/native-2026-12-10
node generate-fixtures.mjs            # writes fixtures/ (auto-run by run.mjs if absent)
go build -o go/bench-go go/main.go
rustc -O -o rust/bench-rust rust/main.rs
node run.mjs --out results.json
```

Each arm implements the same CLI contract: `bench <W1|W2|W3|W4|W5|W6>` prints one
JSON line to stdout (plus a trailing `rssKiB` self-report field that the runner
strips before comparing results across arms).

- W1 startup/help/version (100 runs)
- W2 JSONL scan sums over `fixtures/session.jsonl` (30 runs)
- W3 group-by provider/model aggregation (30 runs)
- W4 `--list-models` table normalization, 128 rows (30 runs)
- W5 filter 10,000 generated model rows: provider=anthropic, context>=256000 (30 runs)
- W6 render 128-row table truncated to 80 cols, FNV-1a checksum (30 runs)
