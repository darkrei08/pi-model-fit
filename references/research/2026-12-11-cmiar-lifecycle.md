# Per-model lifecycle derived from dated snapshots (Track F, minimal slice)

No new database. Lifecycle state is derived, per refresh, from artifacts
that already exist:

- Catalog snapshots: `references/gateway-sync/<date>/catalog.json`,
  `references/opencode-go-sync/<date>/` (dated, immutable).
- Price/allowance evidence: `references/plan-allowances.json` (capturedAt).
- Benchmark evidence: `references/benchmarks/<date>/summary.json`,
  `references/model-observations.json`.
- Route health: health-probe snapshot (separate axis, never merged here).

## States (model axis, kept separate from route health/subscription)

| State | Derivation rule |
|---|---|
| discovered | present in the newest catalog snapshot, absent from every older snapshot |
| enriched | discovered + provider-index/parameter-index row exists |
| qualified | enriched + price evidence present (allowances or catalog price match) |
| candidate | qualified + benchmark evidence row exists |
| validated | candidate + assigned to a role by rank-check/matrix (incumbent or shadow) |
| active | validated + routed (`routes check` match for its roles) |
| degraded | active but latest snapshot drops its declared limits (context/maxOut regressed) |
| quarantined | protocol-incompatible on its only route (e.g. decision model in chat catalog) — route axis stays separate |
| deprecated/retired | absent from newest snapshot after being present in an older one |

Route health (alive/dead/unknown per family/route) and subscription
exhaustion remain separate axes: a qualified model is never globally
disqualified because one subscription is exhausted.

## Incremental rule

Diff newest snapshot vs previous dated snapshot for the same source:
added ids enter at `discovered`; removed ids move to `retired` with the
snapshot date as evidence. Price changes in `plan-allowances.json`
refreshes re-run qualification for affected models only. No full
re-benchmark on refresh; live qualification probes stay Level-5-gated.

## Verification (hermetic, this slice)

`scripts/lifecycle.test.mjs` derives states from fixture snapshots
(added/removed/price-changed) without network or inference. Live
derivation over real snapshots: NOT RUN in CI (dated evidence only).
