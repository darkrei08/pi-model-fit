# Shadow adaptive routing (OI-11, #257)

Ticket #257 of map #261, `darkrei08/pi-model-fit`. Pain header: "Routing
quality should improve from verified evidence (quality/latency/reliability/
quota efficiency per task family) without a second LLM-driven selector or
silent production route changes."

Shadow mode only: `scripts/lib/shadow-routing.mjs` (`shadowRouting`) is a
pure function over `selectRoute` output. It produces a recommendation and
an explainable diff. It never executes a route change.

## Pipeline (unchanged, owned by `scripts/lib/selector.mjs`)

```
hard eligibility (identity, runtime-listing)
-> billing/quota safety (billing-domain, entitlement, quota-policy)
-> capability (capabilities)
-> context/output floors
-> supported effort (+ intent gates 9+, reused from fit-intents)
-> evidence confidence (unknown != pass at every gate)
-> deterministic ranking (selector priority axes, lexicographic, no score)
-> explainable selection (selected / pinned / unknown / unavailable)
```

Shadow mode sits after that pipeline and does not feed back into it:

```
selector output {selected, eligible, candidates[], explanation}
-> keep only candidates with passes === true (or every gate status pass)
-> lexicographic re-rank on the task-family axes below
-> {deterministicSelection, shadowRecommendation, diff, applied:false}
```

A candidate that fails any gate, is unknown at any gate, or carries no
explicit pass evidence is never recommended, however strong its axes look.

## Axes per task family

Lexicographic order, first differing axis decides. No weighted composite
score, no LLM. A missing/unparseable axis value sorts last on that axis
and is never invented. Final tie-break: selector ranking position, then
route ascending.

| Axis | Evidence field (higher wins) |
| --- | --- |
| `quality` | `row.coding` via fit-intents `parseMeasured` |
| `latency` | `row.tps` via `parseMeasured` |
| `reliability` | `row.tb4` via `parseMeasured` (verified-benchmark field on matrix rows; documented proxy) |
| `quotaPreservation` | emitted quota remaining: candidate/row `quotaRemaining` or `quota.remaining`, else caller-supplied `quotaRemainingByDomain[domain]`; absent => unknown (sorts last) |

| Task family | Axis order (first = strongest) |
| --- | --- |
| `coding` | `quality > reliability > latency > quotaPreservation` |
| `review` | `quality > reliability > quotaPreservation > latency` |
| `routine` | `latency > quotaPreservation > quality > reliability` |
| `research` | `reliability > quality > latency > quotaPreservation` |
| `summarizer` | `quotaPreservation > latency > quality > reliability` |

Unknown task family throws (fail closed, like unknown intent/axis in the
selector). Canonical table: `SHADOW_TASK_FAMILIES` in
`scripts/lib/shadow-routing.mjs`.

## Output and diff format

```json
{
  "mode": "shadow",
  "taskFamily": "coding",
  "deterministicSelection": "p/aaa",
  "shadowRecommendation": "p/bbb",
  "shadowReason": "shadow re-ranks gate-passing candidates for task family coding by quality > reliability > latency > quotaPreservation; deterministic ranking preserved as baseline (not applied)",
  "diff": [
    {"route": "p/bbb", "axis": "selection", "deterministicValue": "p/aaa", "shadowValue": "p/bbb", "reason": "..."},
    {"route": "p/bbb", "axis": "quality", "deterministicValue": 50, "shadowValue": 90, "reason": "task family coding ranks quality (...): shadow 90 vs deterministic 50; ..."},
    {"route": "p/bbb", "axis": "latency", "deterministicValue": 100, "shadowValue": 300, "reason": "..."},
    {"route": "p/bbb", "axis": "reliability", "deterministicValue": 10, "shadowValue": 80, "reason": "..."},
    {"route": "p/bbb", "axis": "quotaPreservation", "deterministicValue": 100, "shadowValue": 900, "reason": "..."}
  ],
  "applied": false,
  "applyGate": "explicit-apply-required"
}
```

Diff rules:

- Every entry is `{route, axis, deterministicValue, shadowValue, reason}`.
- When the routes differ: one `selection` entry plus one entry per axis
  whose value actually changes; unchanged axes emit no entry.
- When shadow agrees with deterministic: `diff` is `[]` and
  `shadowReason` says so.
- When no candidate passes every gate: `shadowRecommendation` is `null`,
  `shadowReason` is "no candidate passes every selector gate; shadow
  recommendation is null", and `diff` holds a single `selection` entry
  with `shadowValue: null` carrying that reason.

## Apply-gate contract

- `applied` is always `false`; `applyGate` is always the literal
  `explicit-apply-required` (exported as `APPLY_GATE`).
- The function imports no filesystem/config module, writes nothing, and
  mutates no pins, settings, or inputs (proven by deep-freeze +
  snapshot-compare in `scripts/shadow-routing.test.mjs`).
- Applying a recommendation requires a separate, explicit,
  operator-authorized apply step. No such step exists in this ticket.
  Automatic route changes: **NOT RUN**.

## NOT RUN / evidence limits

- Live evidence: **NOT RUN**. Depends on #192; this ticket uses synthetic
  fixtures only (in-memory rows through the real `selectRoute`).
- Automatic route changes: **NOT RUN** (shadow only, by contract above).
- Full test suite: see the ticket report; the required verification is
  `node --test scripts/selector.test.mjs scripts/recommend-periodic.test.mjs scripts/shadow-routing.test.mjs && git diff --check`.
