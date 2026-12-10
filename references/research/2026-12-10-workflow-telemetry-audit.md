# Workflow telemetry audit (CP-07, bounded)

Date: 2026-12-10
Method: mechanical aggregation over existing local records only. No new
benchmarks, no live generation. Session files were streamed and summed by a
script; message contents were not read into the audit.

## Token semantics differ by source (verified per row)

| Source | `input` means | Cache reads | Total |
| --- | --- | --- | --- |
| Pi session `usage` | **uncached** input | `cacheRead` separate | `input+output+cacheRead+cacheWrite` (193265/193265 rows) |
| CPA Usage Keeper | input **including** cached | `cache_read_tokens` (duplicated as `cached_tokens`) | `input_tokens+output_tokens` (29203/29203 rows) |
| Agent Beacon | `input_tokens` as reported | nested `cache_read.input_tokens` | not a single total |

Raw totals from different sources are not commensurable without these
conversions. A cache-inclusive total is never a billed-token figure.

## What the records contain

- **Pi sessions** (4145 files, 2026-09-21..2026-12-10, all projects):
  uncached input 1170626865, output 102347504, cache reads 25315966811,
  cache writes 18312936; 274762 tool calls; 1006 compaction entries.
  The pi-model-fit subset (159 files): input 103793814, output 8467232,
  cache reads 3417001176, 123 compactions, 245 `workflow` calls,
  167 `gentle_review` calls. This worktree subset: 1 compaction in 336
  assistant messages.
- **Agent Beacon** (rotation-limited local logs, ~2026-12-09..10):
  3526 token.usage events; 0 duplicated event ids in 16567 ids, so no
  duplicate presentation in the retained window.
- **CPA Usage Keeper**: the live DB stops at 2026-10-31 (29203 rows,
  2026-10-14..31) although the container is healthy and December logs exist.
  December provider consumption is therefore **not in the inspected DB**;
  that is a keeper-side gap, not a measurement made here. In the October
  window, `cached_tokens == cache_read_tokens` in every row (duplicate
  presentation of one metric); `execution_id` is distinct for all rows and
  reused group keys carry different tuples, so duplicate execution is not
  shown. Gateway-accounted `cost_usd` sums to 119.26 for that window; it is
  price-rule accounting, not proven provider billing.
- **Reports** contain no consumption measurements (the benchmark report
  states inference NOT RUN, consumption UNKNOWN).

## Cycle A vs Cycle B

The two reported cycles (A: 3395241 total, 796.4s; B: 12167484 total of which
11605760 cache reads, 2764.2s) use different workloads and neither maps to
any extracted session set. B's non-cache component is 561724 tokens
(512754 uncached input + 48970 output); its tok/s is consistent with an
output-based definition. A's decomposition is not supplied. **No causal
claim follows from comparing the two**, and none is made here.

## Gaps (documented, not filled)

1. No generation wall-clock duration in Pi sessions or Beacon; CPA latency
   is per-request gateway latency. Cycle durations cannot be reproduced.
2. No nonzero provider-accounted cost in Pi sessions or Beacon.
3. CPA December data missing from the inspected DB (see above).
4. Cache writes are provider-dependent (0 in every pi-model-fit subset).
5. No direct retry counter anywhere; only proxies (error stop reasons,
   failed tool results, `workflow_retry` calls: 30 globally).
6. Compaction frequency is measurable only in Pi sessions.

Duplicate execution by toolCallId was NOT RUN. Nothing here shows a runtime
safety or performance regression attributable to the conservative window
bounds; the 20.18% SubQ context reduction is recorded in
`2026-12-10-installed-package-policy-parity.md`.
