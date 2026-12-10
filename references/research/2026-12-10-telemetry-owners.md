# Telemetry owners (MF-12, #135)

Date: 2026-12-10. One normalized telemetry view built ONLY from existing
measurement owners: no new collector, no daemon, no invented fields, no
pricing-as-spend conflation. Measured against `dev`.

Implementation: `scripts/lib/telemetry-sources.mjs` (source registry +
`normalizeObservation` + bounded Keeper read), additive export
`collectSessionObservations` in `scripts/usage.mjs` (same internal
`sessionFiles`/`readLines` scanner as `collectUsage`, no forked parser),
additive `observations`/`telemetrySources` in `scripts/observed-usage.mjs`,
flowed additively through `model-fit usage audit --json`
(`scripts/lib/command-registry.mjs`). No new CLI command. Existing
`models` rows, fields and exit codes are unchanged.

## Ownership table

| Measurement | Authoritative owner | Transport / how reached | Fields actually emitted (verified 2026-12-10) | Freshness | Gaps |
| --- | --- | --- | --- | --- | --- |
| Per-request tokens, cache, duration, effort, error (Pi) | Pi session JSONL via `scripts/usage.mjs` scanner | file: `$PI_CODING_AGENT_DIR/sessions/**/*.jsonl` (default `~/.pi/agent/sessions`) | `message.provider`, `message.model`, `message.thinkingLevel`, `message.durationMs`, `message.stopReason`, `message.timestamp`, `usage.input` (uncached), `usage.output`, `usage.cacheRead`, `usage.cacheWrite`, `usage.reasoning`, `usage.totalTokens`, `usage.cost.total`, `usage.cost.totalFromProvider` | append-only live logs; scan window by mtime + timestamp | no TTFT, no TPS, no retry counter, no role; effort is the recorded thinking level |
| Per-event tokens, cache, cost (Beacon) | Agent Beacon endpoint log via `scripts/observed-usage.mjs` (`readEvents`/`aggregate`) | file: `~/.beacon/endpoint/logs/runtime.jsonl` (also `/var/log/beacon-agent/runtime.jsonl`); CLI `beacon token-usage --json` exists on PATH, no credentials needed | `timestamp`, `model`, `harness.name`, `session.id`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens`, `gen_ai.usage.cache_creation.input_tokens`, `gen_ai.usage.cost_usd`, `gen_ai.usage.reasoning.output_tokens` | rotation-limited local log (CP-07 saw ~2026-12-09..10 window) | no provider, no effort, no duration/TTFT/TPS/retries; `input_tokens` semantics "as reported" (CP-07), so it is NOT relabelled uncached |
| Per-request tokens, TTFT, latency, effort, cost, failure (Keeper) | CPA Usage Keeper HTTP API | http localhost: `GET /api/v1/usage/events`, session-cookie or API-key login (`references/research/2026-12-08-cpa-usage-keeper-surfaces.md`) | `provider`, `model`, `reasoning_effort`, `timestamp`, `ttft_ms`, `latency_ms`, `input_tokens` (cache-INCLUSIVE), `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `total_tokens`, `cost_usd`, `cost_available`, `failed`, `status_code` | live DB stops 2026-10-31 per CP-07 although container healthy; December gap is keeper-side | requires credentials (see probes); reports effort only, never effective effort; no generic quota |
| Gateway catalog / quota signals | CLIProxyAPI gateway via `scripts/cliproxyapi-catalog.mjs` / `cliproxyapi-sync.mjs` | http localhost:8317; env names `CLIPROXYAPI_MODELS_URL`, `CLIPROXYAPI_TOKEN` (token env name overridable via `CLIPROXYAPI_TOKEN_ENV`) | catalog fields only (`id`, `object`, `created`, `owned_by`); no per-request telemetry on a safe read path | live when authenticated | `GET /v0/management/usage-queue` POPS records (destructive) — not a read path; management/config endpoints are secret-bearing |
| Memory observations | Engram (`engram` CLI on PATH; memory domain) | cli / MCP | session/observation metadata, no token/latency/cost measurements | live store | emits no telemetry measurements; registered, not integrated |
| Benchmark summaries | `references/benchmarks/`, `reports/` via `scripts/ingest-benchmarks.mjs` | file | dated task aggregates with their own schema | dated artifacts | not per-request observations; registered, not integrated |

## Normalized observation

`normalizeObservation(raw, {source})` returns
`{source, provider, model, effort, role, timestamp, ttftMs, outputTps,
durationMs, inputUncached, outputTokens, cacheRead, cacheWrite, retries,
error, providerAccounted, pricingBasis, missingFields}`.

Rules (no estimation anywhere):

- A field is copied only from a field the source literally emits; otherwise
  it is `null` and listed in `missingFields`.
- `outputTps` is never derived from output/duration (only a literal
  `output_tps`/`tokens_per_second` would pass through).
- `inputUncached` maps only Pi `usage.input` (verified uncached, cacheRead
  separate). Keeper `input_tokens` includes cached tokens (CP-07) and
  Beacon `input_tokens` is unproven, so both stay `null` there.
- `durationMs`: Pi `message.durationMs`; Keeper `latency_ms` (per-request
  gateway latency, CP-07) only for keeper rows. Beacon emits neither.
- `error`: only literal error signals (Pi `stopReason="error"`/
  `errorMessage`, Keeper `failed`/`status_code>=400`, raw `error` string).
- `role`, `retries`, `ttftMs`, `outputTps`: no current owner emits them for
  Pi/Beacon rows, so they are `null` + `missingFields` (Keeper emits
  `ttft_ms` only). Compaction is measurable only in Pi sessions (CP-07) and
  is not part of this record shape.

## Pricing vs spend semantics

- Any emitted cost lands in `providerAccounted.costEquivUsd` — never named
  spend.
- `pricingBasis: "api-equivalent"` unless the source itself marks the
  figure provider-billed (Pi `usage.cost.totalFromProvider === true` →
  `"provider-accounted"`). CP-07: gateway `cost_usd` is price-rule
  accounting, not proven provider billing.
- `providerAccounted.tokens` passes through only a literal total
  (`usage.totalTokens` / `total_tokens`); no total is computed by summing.
- Quota: only provider-accounted numbers a source literally emits pass
  through. Opaque subscription quota stays `null` (unknown), consistent
  with `scripts/quota.mjs` — nothing here invents a token quota.

## Source audit probes (2026-12-10, read-only, bounded, values redacted)

| Probe command | Result (redacted) |
| --- | --- |
| `gh issue view 135 --repo darkrei08/pi-model-fit` | MF-12 [P1] scope + acceptance as briefed |
| `command -v beacon engram` | both on PATH (`/usr/bin/beacon`, `/usr/local/bin/engram`) |
| `ls -l ~/.beacon/endpoint/logs/runtime.jsonl` | present, ~8.9 MB, mode 0600 |
| python key-count over first 2616 Beacon log lines | `gen_ai.usage` keys: `input_tokens`, `output_tokens`, `cache_read.input_tokens`, `cache_creation.input_tokens`, `cost_usd`, `reasoning.output_tokens` (1042 rows); no provider/effort/duration keys |
| `timeout 5 beacon token-usage --help` / `--json --top 1` | CLI works unauthenticated; totals carry `cost_usd`, `estimated_cost_usd`, `effective_cost_usd`, `cost_source` — existing `observed-usage.mjs` already reads the same log directly, so no CLI scrape was added |
| python key-count over 500 Pi assistant messages (200 newest files) | every message: `provider`, `model`, `usage`, `stopReason`, `timestamp`, `durationMs`, `thinkingLevel`; `usage`: `input`, `output`, `cacheRead`, `cacheWrite`, `reasoning`, `totalTokens`, `cost{input,output,cacheRead,cacheWrite,total,totalFromProvider}` |
| `timeout 5 docker ps` (filtered) | `cliproxy-stack-cpa-usage-keeper-1` healthy on :8080; `cliproxy-stack-cli-proxy-api-1` on :8317 |
| `curl --max-time 3 http://127.0.0.1:8080/ping` (+`/status`, `/healthz`, `/readyz`) | 200 (SPA shell / health) |
| `curl --max-time 3 http://127.0.0.1:8080/api/v1/status` and `/api/v1/usage/events?limit=1` | 401 unauthenticated |
| `curl --max-time 3 http://127.0.0.1:8317/v1/models` | 401 `Missing API key` (value not printed) |
| `curl --max-time 3 http://127.0.0.1:8317/healthz` | 200 |
| `env` names filtered for beacon/keeper/cpa/cliproxy/engram | none configured (`PI_CODING_AGENT_DIR` etc. only); `CLIPROXYAPI_MODELS_URL`/`CLIPROXYAPI_TOKEN` unset |
| `timeout 5 engram stats --project pi-model-fit` | works; memory statistics only (no measurements) |
| config file key names in `~/.pi/agent/cliproxyapi.json` | keys `baseUrl`, `apiKey` (values never printed); used by the existing catalog sync, exposes no telemetry |

## Integrated vs deferred

Integrated (existing owners, reused code):

- Pi session JSONL — via `collectSessionObservations` in `usage.mjs`
  (additive export over the incumbent scanner), normalized in
  `lib/telemetry-sources.mjs`.
- Agent Beacon log — via existing `readEvents` in `observed-usage.mjs`.
- CPA Usage Keeper — `fetchKeeperObservations` behind env presence checks
  (`CPA_USAGE_KEEPER_URL` + `CPA_USAGE_KEEPER_TOKEN`, names only), bounded
  at 5 s, failures degrade to `availability: "unreachable"`, never throw,
  never block the JSONL path. On this host the env is unset, so the row is
  `absent` with the exact reason (401 probe above); the code path is
  covered by fake-transport tests. No daemon/polling added.

Deferred with exact reasons (registered in `telemetrySources` output):

- CLIProxyAPI gateway usage: no safe read path (usage-queue pops records;
  catalog/config endpoints are authenticated and/or secret-bearing).
- Engram: memory store, emits no measurements.
- Research/benchmark artifacts: dated aggregates, different schema.

## Scanner benchmark + incremental decision

Fixture (`scripts/telemetry-fixture.test.mjs`, deterministic seeded LCG,
synthetic redacted JSONL): 200 files x 50 assistant entries = 10,000
entries in tmp dirs. Existing scanner + normalization retained the
5,000-record cap with `truncated: true`, `total = 10000`, in ~0.25-0.38 s
measured inside the test run (test duration 377 ms first run incl.
generation; whole fixture test file 0.55 s). Bound asserted: < 30 s.

Real-host reference (MF-02,
`references/research/2026-12-10-performance-baseline.md`): `usage.mjs`
30-day full scan = 13-15 s median over 1,827 files / 84,798 entries.
Real `model-fit usage audit --json --days 7` after this change: exit 0,
9.3 s wall, 26,480 total observations, 5,000 retained (cap), truncated.

Decision: NO incremental parsing. The fixture proves normalization adds
negligible cost over the incumbent scanner; the real cost is the
pre-existing full scan that `usage.mjs` already pays on every invocation
(MF-02). Incremental state would be new machinery (offsets/cache invalidation
across live append-only logs) to optimize a path this feature does not
make slower per entry; revisit only if a future consumer needs repeated
scans in a tight loop. The 5,000-record cap bounds output size today.

## Verification (this change)

- `node --test scripts/telemetry-sources.test.mjs scripts/telemetry-fixture.test.mjs` — see final report for run output.
- `node scripts/model-fit.mjs usage audit --json --days 7` — exit 0, JSON parses, `observations` present, `telemetrySources` rows present.
- `npm test`, `npm run package:check` — see final report.

NOT RUN: live Keeper fetch (no credentials configured on this host; fake
transport covers the code path); gateway authenticated reads (would need
`CLIPROXYAPI_TOKEN`, and no safe telemetry read path exists regardless);
`beacon token-usage` as an integration path (incumbent log read already
covers the owner; CLI used only as a probe).
