# Local evaluation methodology and benchmark row contract

Date: 2026-12-09. Ticket: #105 (map #96). Directive references: WF-048, IMP-025.

## Question

What is measured locally, on which tasks, and what makes a benchmark row admissible as
evidence?

## Constraints from existing evidence

- `references/benchmarks/2026-11-21/summary.json` rows carry no `harnessVersion`,
  `modelVersion` or `benchmarkVersion`; `rank-check` reports them as `pinnedMissing` and
  treats them as level 4 with an explicit gap.
- No component records the reasoning effort a backend applied (#92, #103), so no local
  measurement can claim it.
- Quota and cost are only observable through CPA Usage Keeper, whose authenticated routes
  need an operator session.

## What is measured

Per role task, four quantities, each with its own source:

1. **Correctness**: a deterministic check (exit code, exact expected output, or an
   assert-based script). An LLM judge is allowed only where no check can exist, and its
   verdict is recorded as `judge`, never as `PASS`.
2. **Latency**: wall time of the task, median of N repeats.
3. **Cost per successful task**: observed usage (input, output, cache read/write) times the
   published price of the route; a route without a price records `unknown`, never 0.
4. **Delivery confidence**: `verified | declared | sent | none` as `rank-check` defines it.

## Task set

A fixed, versioned suite of repository tasks with exact expected outcomes, one per role
family: fix a failing unit test, add a missing validation, answer a routing question from the
catalog, produce a bounded refactor. Each task ships its check as a script, so the suite runs
with `node --test` and no LLM judge by default.

## Row contract

A benchmark row is admissible only when it records:

- `harnessVersion` - the suite version (a Git tag or the suite file hash);
- `modelVersion` - the exact model id and, where the provider publishes one, the snapshot;
- `benchmarkVersion` - the task id plus the check hash;
- the command line, `N`, the median and the spread;
- the route, the requested effort and the delivery confidence;
- `UNKNOWN` for anything not observed.

A row missing any of the three pins is displayed but never used to rank (the current
`pinnedMissing` behavior, kept).

## What stays UNKNOWN

Backend-applied effort, provider-side quota consumed per task, and human-perceived quality.
They are named in every report instead of being estimated.

## Boundary

pi-model-fit owns this contract and the deterministic checks; running the suite against paid
routes is an operator action, bounded by the shared-budget policy
(`references/research/2026-12-09-shared-budget-reservation.md`).
