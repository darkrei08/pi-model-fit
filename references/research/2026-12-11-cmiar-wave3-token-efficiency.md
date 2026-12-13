# Development token efficiency — wave-3 measurement (2026-12-11)

Source: existing telemetry only (`node scripts/model-fit.mjs usage --json`,
local Pi session records, 30-day window). No new instrumentation added.
Memory note: `.ai/manifest.yml` was read before Engram recall; the pinned
`engram_name: pi-model-fit` was used (this worktree basename is `dev`).

## Measured (this host, 2026-12-11)

- 32 routes, 65,384 requests, 65,384 session entries.
- Uncached input: 401,190,705 tokens. Cache read: 7,931,472,680.
  Output: 37,917,028. Cache write: 0 in this aggregate.
- Cache hit ratio (cacheRead / (input + cacheRead)): 95.2%.
- Amplification (total processed / (uncached input + output)): 19.06x —
  dominated by cache reads, i.e. long-context reuse, not uncached waste.
- Last 5h: 20.2M uncached input vs 235.3M cache read (92% hit in-window).

## Interpretation limits (explicit)

- Aggregate per-session counters from the brief (14,543,457 and
  21,807,847; 126k cache miss) are token counters, NOT monetary charges.
  Subscription routes in this data report cost 0.
- Reasoning-token split: NOT RUN from this aggregate — `usage.mjs`
  aggregates input/output/cacheRead/cacheWrite only. Keeper records
  carry `reasoning_tokens` (surfaces doc 2026-12-08) but live Keeper
  creds are ABSENT (wave-3 Track 1), so no per-ticket reasoning or
  compaction/recap/delegation split could be produced from evidence.
- Session Recap format failure on `muse-ember-1.1:free`: no recap code
  exists in this repository (grep: no matches in scripts/ or the Keeper
  surfaces doc). Nothing in this repo to fix or attribute; the failure
  belongs to the harness extension that owns recap formatting.
- Per-completed-ticket amplification: NOT RUN — no ticket↔session join
  key exists in the local telemetry. Recommended next evidence step
  (needs Keeper creds): join Keeper usage rows (`reasoning_effort`,
  token fields) to workflow run ids, then compute per-ticket uncached
  input + output + reasoning, excluding cache reads.

## Efficiency actions taken in wave 3 (process, not code)

- Targeted source reads (named files/ranges) instead of repo-wide dumps;
  the previous master prompt was not reinjected (this session worked
  from Engram #3690 + issue bodies via `gh`).
- Hermetic fixtures for all quota work: zero upstream calls in tests.
