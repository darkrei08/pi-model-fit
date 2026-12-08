# The recommendation algorithm

Wayfinder ticket #90 of map #66, `darkrei08/pi-model-fit`.

Question: what algorithm produces the final recommendation without an LLM call. How are
row-scoped evidence, role floors, the capacity constraint and the confidence levels combined
into a deterministic ranking, and how does it fail safely when evidence is thin.

Inputs (not redone here): #82 row schema and ranking rule, #83 confidence scale and
contradiction rule, #88 role requirement schema, #85 capacity and margin, #87 token estimate,
#84 task classes, #89 pricing precedence, the free SubQ route note, and
`references/threshold-policy.json`.

Commands run for this note (read-only, no quota):

| Command | Result |
| --- | --- |
| `node scripts/catalog.mjs --json` | 80 rows, 4 providers (openai-codex 10, anthropic 16, google 24, opencode-go 30) |
| `pi --list-models` | 127 live routes |
| `node scripts/inventory.mjs --json` | 21 roles, 5 assigned to routes that have a catalog row, 16 to routes that do not |
| `node scripts/inventory.mjs --table` | role to route listing |
| `node scripts/usage.mjs --table` | observed tokens and cost per route |

Files read as data: `references/threshold-policy.json`, `references/plan-allowances.json`,
`references/model-observations.json`, `references/comparison-canon.md`.

A check implementation of the pipeline below, `scripts/rank-check.mjs`, was run on those
inputs. Every count in the worked examples is its output, not an estimate.

Confidence tags used per #83: artifact-backed, measured, snippet-only, opinion.

## 1. What the algorithm consumes

Five inputs, each with one owner:

| Input | Shape | Owner |
| --- | --- | --- |
| `catalog` | route rows: provider, id, reasoning, ctx, maxOut, in, out, cacheRead, levels | `node scripts/catalog.mjs --json` (pi.dev catalog) |
| `listed` | set of `provider/model` | `pi --list-models` (live harness) |
| `role` | floors and preferences | `references/threshold-policy.json` (#88) |
| `evidence` | rows of #82, each with a confidence level of #83 | `references/model-observations.json`, `references/comparison-canon.md`, research notes |
| `capacity` | per billing domain: window allowance, observed usage | `references/plan-allowances.json`, `node scripts/usage.mjs --table`, Keeper |

The `catalog` and `listed` inputs answer different questions and are never merged. The pi.dev
catalog says what a route declares anywhere; the live listing says what this install serves.
On 2026-12-08 only 30 of the 80 catalog rows are also live, and all 30 belong to
`opencode-go` (measured, from the two commands above).

## 2. Number discipline

Everything is an integer. No stage produces a float.

- Money: micro-USD (1e-6 USD). A price per million tokens of `0.003625` is the integer
  `3625`. Every `in`, `out` and `cacheRead` value in the 80 catalog rows has at most 6
  decimals, so the scale is exact for all of them (measured: the longest is 6 decimals).
  A value with more than 6 decimals is `invalid-input`, never rounded.
- Percentages and success rates: basis points (`8670` = 86.7%).
- Tokens: integers.
- Ratios (cost per success, margin): kept as an integer numerator and denominator, compared
  by cross multiplication. A ratio is printed only as a rounded decimal with the rounding
  rule named (`floor`).

## 3. Pipeline stages

Seven stages, in this order. Each stage removes candidates or annotates them; none adds one.

### 3.1 Eligibility (role floors)

- Input: `catalog` rows, `role` floors (#88).
- Output: per route `eligible` with `assignedEffort`, or `excluded` with one `why_not` entry
  per failing floor (all failures, not the first).
- Rules:
  - `min_context` and `min_output` compare against the catalog row, never a marketing claim.
  - `min_effort` is set membership with the next-level-up rule: `assignedEffort` is the
    smallest declared level whose rank is at or above the required level. No declared level
    at or above it means `min_effort` fails. Rounding down is never allowed.
  - `needs_reasoning` splits in two: the route must declare `reasoning: true` here, and the
    delivered effort must be verified in stage 4. An unverified delivery is unmet, not met.
  - A level name outside the fixed ladder fails closed (`effort_level_unrecognized`).
  - A role absent from `threshold-policy.json` is `unroutable by policy` (#88). 6 of the 21 installed roles are in that state (21 from `inventory.mjs`, 15 covered by the policy file).
- Failure state: no eligible route gives verdict `unroutable`, with the failing field and the
  number of routes that failed it.

### 3.2 Route-shape verification

- Input: eligible candidates, `listed`, catalog row.
- Output: `verified` or `excluded` with `why_not`.
- Checks: the route is Pi-listed; `maxOut < ctx` (a max output equal to the whole context is a
  catalog artifact, not a limit); every declared level is in the ladder; the effort ladder is
  known at all (a Pi-listed route with no catalog row has `levels: unknown` and cannot satisfy
  a `min_effort` floor); the price is present (a missing price is a warning, not a removal,
  because a route can still be ranked on context and id).
- Failure state: `unroutable` with `failed_stage: shape`, or `no-verified-route`.
- Universe gap: the candidate universe of the catalog-driven pipeline is the 80 catalog rows. The rank-check in sections 5 and 6 runs on the 37-route gateway catalog of 2026-11-21, because the probe rows are the only route-and-effort-pinned evidence; its universe counts are printed there. A route that is live but has no catalog row is reported, never silently dropped: it appears once as `universeGap` (97 routes on 2026-12-08) and, when it is the role's current route, as `current: not evaluable`. It cannot be a candidate because its effort ladder is unknown, and an unknown ladder is not an empty one.
- Measured on 2026-12-08: 4 catalog rows have `maxOut >= ctx`
  (`opencode-go/grok-4.7`, `opencode-go/kimi-k3`, `opencode-go/kimi-k3.1-pro`,
  `opencode-go/subq-savant-1.4-free`). 97 of the 127 live routes have no catalog row, so their
  effort ladder is unknown.

### 3.2a Current assignment (annotation, not a filter)

The role's current route comes from `inventory.mjs`. It is annotated, never silently replaced:

- If the current route has no catalog row (`effort_levels_unknown`), the report says
  `current: not evaluable` and a change requires an explicit policy decision (#89: runtime
  shape wins, but an unobserved value stays unknown).
- 16 of the 21 live role assignments are in that state on 2026-12-08 (measured).

### 3.3 Capacity filter

- Input: verified candidate, billing domain, window allowance, observed usage, token estimate
  range from #87.
- Output: `pass`, `warn`, `block` or `unknown`, plus the numbers used.
- Rules (#85, #87):
  - `cost_high = tokens_in_high * price_in + tokens_out_high * price_out`, in micro-USD. The
    upper bound of the estimate range is used, never the midpoint.
  - The price is the worst published price for the window: when a peak multiplier exists it
    is applied, because the algorithm may not read the clock to know which window is active.
    `price_basis` records `peak` or `catalog`.
  - `hard_stop = 80% of the window allowance` while no measured error exists.
  - `block` when `cost_high > hard_stop`. `warn` when `cost_high > 50%` of the remaining
    allowance. `unknown` when the allowance is not published or not recorded locally.
  - `unknown` does not remove the candidate, and it never means unlimited: a `$0` price with
    no published allowance is `unknown`, not `pass` (#89, section 5 item 9).
- Failure state: all blocked gives `capacity-blocked`. `unknown` makes any assignment
  `provisional`.

### 3.4 Evidence filter (confidence >= 3)

- Input: candidate, `evidence`, role task class.
- Output: `sufficient` (with the in-scope rows) or `insufficient` (with `missing_rows`), or
  `disputed`.
- Row scope, in order, each rejection recorded with a code:
  1. `route` must equal the candidate route. A row measured on `cliproxyapi/gpt-6-luna` says
     nothing about `opencode-go/gpt-6-luna` (#82 pins the route).
  2. `task_class` must match the role's class, or the row must be class-independent (`*`).
  3. Pinned fields must match the live configuration: harness and harness version, benchmark
     version, model version. A row from Pi 1.6.0 is `superseded` on Pi 1.8.0. A field that is
     present and different is a mismatch; a field that was never recorded is `pinned_missing`
     and makes the assignment provisional, because section 10 lists it as necessarily unknown.
  4. `confidence >= 3`. Level 2 is a hint, level 1 is an unsupported preference.
  5. `disputed` or `contradicted` rows are excluded and set the run state (#83: a
     contradiction is a state, not a penalty).
- Sufficiency: at least one level-4 row, or at least two level-3 rows, for the required
  facets. Two facets exist: `capability` (a quality metric) and `delivery` (what effort the
  backend actually applied, required when `needs_reasoning` is a floor). #83 is applied
  strictly: a row gets the highest level whose requirements it fully meets, and one missing
  requirement drops it to the next level. Level 3 requires model, effort, harness and
  benchmark version identified, so a row with `effort: unknown` is level 2, never level 3.
- Consequence of the strict reading: every official benchmark row that does not pin a route
  and an effort is level 2, so it cannot move a recommendation. The 2026-11-21 probe rows
  are the only route-and-effort-pinned rows in this repository and they are level 4.
- Failure state: no sufficient candidate gives `insufficient evidence`, exactly that
  sentence, plus the enumerated `missing_rows`.

### 3.5 Ordering

- Input: sufficient candidates.
- Output: a total order and, for each adjacent pair, a claim: `dominant`, `trade-off`,
  `indistinguishable` or `policy`.
- Key tuple, compared lexicographically, lower wins:

  | Key | Field | Direction | Absent value |
  | --- | --- | --- | --- |
  | k1 | `evidence_level` (max in-scope level) | higher wins | 0 |
  | k2 | `success_bps` (only when rows are comparable) | higher wins | sorts last |
  | k3 | `cost_per_success_micro` | lower wins | sorts last |
  | k4 | `cost_high_micro` (estimate upper bound) | lower wins | sorts last |
  | k5 | `ctx` | higher wins | sorts last |
  | k6 | `maxOut` | higher wins | sorts last |
  | k7 | `route` (byte order) | lower wins | never absent |

- `dominant` requires #82's dominance on `success`, `cost` and `latency` together. With fewer
  than three shared known metrics a pair is never dominant, and the order is a `trade-off` or
  a `policy` order, which the output says.

### 3.6 Tie-break

- The last key is the route string, so no two distinct candidates compare equal: the order is
  total and sort stability is irrelevant.
- The tie-break sequence is exactly k2 to k7 above, applied in order, with no implicit
  secondary key (no object key order, no array position).
- In Example A no two adjacent candidates tie on k1 to k6, so k7 is not reached there.

### 3.7 Explanation

- Input: the full candidate records.
- Output: one sentence per candidate from a fixed template set, filled only with fields of
  the record. No free text is generated, no model is called.
- Templates:
  - assignment: `<route>:<effort> for <role>. Floors met (<ctx>/<maxOut>/<effort>), capacity
    <state>, evidence <level> (<row ids>). Requested <effort_req>, assigned <effort>
    (next declared level up from [<levels>]).`
  - trade-off: `<A> vs <B>: <A> costs <n> micro-USD less per estimated task; <B> offers <m>
    more context tokens.`
  - why-not: `<route>: <code> (<observed> vs required <required>).` One line per entry.
  - insufficient: `insufficient evidence. Missing rows: <n>.`

## 4. Pseudocode

```
LADDER = ["off","minimal","low","medium","high","xhigh","max"]     # fixed, never derived

recommend(roleName, catalog, listed, policy, evidence, allowance, usage):
  role = policy.roles[roleName]
  if role is null: return Report(verdict="unroutable", reason="role has no floors")
  rows = sort(catalog, r -> r.provider + "/" + r.id)          # canonical order
  cands = []

  # Stage 1: eligibility
  for r in rows:
    route = r.provider + "/" + r.id
    why = []
    if r.ctx    < role.context: why += [min_context(r.ctx, role.context)]
    if r.maxOut < role.output:  why += [min_output(r.maxOut, role.output)]
    if any(l not in LADDER for l in r.levels): why += [effort_level_unrecognized]
    ups = [l for l in r.levels if l in LADDER and idx(l) >= idx(role.effort)]
    effort = min(ups, by idx) if ups else null
    if effort is null: why += [min_effort(role.effort, r.levels)]
    if role.needsReasoning and r.reasoning != true: why += [needs_reasoning_unsupported]
    cands += Candidate(route, r, effort, why, stage="eligibility")

  # Stage 2: route-shape verification
  for c in cands where c.why is empty:
    if c.route not in listed: c.why += [not_pi_listed]
    if c.r.maxOut >= c.r.ctx:  c.why += [maxout_equals_context(c.r.ctx, c.r.maxOut)]
    if c.r.levels is null:     c.why += [effort_levels_unknown]
    if c.r.in is null:        c.warn += [price_unknown]
    if c.why: c.stage = "shape"

  # Stage 2a: annotate the current assignment, never replace it silently
  current = inventory.role(roleName)
  currentEvaluable = current.route in catalog and catalog[current.route].levels is not null

  # Stage 3: capacity
  for c in cands where c.stage is null:
    dom = billingDomain(c.route)
    allow = allowance[dom][c.r.id].monthlyUsd           # may be null
    window = allow * windowShare(dom, "5h")               # integer, micro-USD
    pin  = peak(c.r.in)  ; pout = peak(c.r.out)           # worst published price
    costHigh = (est.inHigh * pin + est.outHigh * pout) / 1000000
    c.capacity = if window is null: "unknown"
                 else if costHigh > window * 80 / 100: "block"
                 else if costHigh > window * 50 / 100: "warn"
                 else "pass"
    if c.capacity == "block": c.why += [capacity_exceeded]; c.stage = "capacity"

  # Stage 4: evidence
  for c in cands where c.stage is null:
    rows = []
    for e in sort(evidence, e -> e.id):
      if e.route != c.route:                      rows += [out(e, route_mismatch)]; continue
      if not (e.task contains "*" or roleTask(roleName)): rows += [out(e, task_mismatch)]; continue
      if e.pinned mismatches live:                rows += [out(e, pinned_mismatch)]; continue
      if e.confidence < 3:                        rows += [out(e, below_threshold)]; continue
      if e.state in {disputed, contradicted}:     rows += [out(e, e.state)]; run.state = e.state; continue
      rows += [in_scope(e)]
    cap = in_scope rows with facet=capability
    del = in_scope rows with facet=delivery
    level = max(e.confidence for e in in_scope, default 0)
    c.sufficient = (len(cap) >= 2 or any(e.level == 4 for e in cap))
                   and (not role.needsReasoning or len(del) > 0)
    if role.needsReasoning and len(del) == 0: c.why += [needs_reasoning_unverified]
    if not c.sufficient:                     c.why += [evidence_insufficient]; c.stage = "evidence"

  # Stage 5 + 6: ordering and tie-break
  ok = [c for c in cands if c.stage is null]
  key(c) = [-c.level, absentLast(-c.success), absentLast(c.cps), absentLast(c.costHigh),
            -c.ctx, -c.maxOut, c.route]
  ordered = sort(ok, key)                     # comparator never returns 0 for distinct routes
  for (a, b) in adjacent(ordered): a.claimVs(b) = classify(a, b)   # dominant | trade-off | indistinguishable | policy

  # Stage 7: explanation
  return Report(ordered, excluded=cands where stage is not null, explanations=templates(...))
```

## 5. Worked example A: evidence suffices, an assignment is produced

Target: role `developer`, task class `bounded-implementation`, evaluated through the probe's
`code` task. Floors from `threshold-policy.json`: context 200000, output 32768, effort
`medium`, needsReasoning false.

`node scripts/rank-check.mjs --role developer`:

```
universe  catalog 37, listed 127, gap 106 (listed routes with no catalog row)
evidence census  probe 159 rows: all level 4 (route and effort pinned); 8 use an effort outside the fixed ladder and cannot be assigned. Official 26 rows: all level 2 (no route, and effort unknown or not the only pin).
== developer  task=code  floors=200000/32768/medium  reasoning=no
current  cliproxyapi/gpt-5.6-sol:high  evaluable=yes
eligibility  28 excluded, 9 eligible
shape        3 excluded, 6 verified
capacity     0 blocked
evidence     0 insufficient, 6 sufficient
ordering     6 ranked
  #1 cliproxyapi/gpt-6-luna:medium  level=4 success=10000 cps=36200 cost=36200 capacity=unknown ctx=272000 maxOut=128000 claim=dominant
     evidence bench-2026-11-21:cliproxyapi/gpt-6-luna:medium; pinned missing harnessVersion, modelVersion, benchmarkVersion
  #2 cliproxyapi/gpt-5.6-luna:medium  level=4 success=10000 cps=77200 cost=77200 capacity=unknown ctx=272000 maxOut=128000 claim=dominant
     evidence bench-2026-11-21:cliproxyapi/gpt-5.6-luna:medium; pinned missing harnessVersion, modelVersion, benchmarkVersion
  #3 cliproxyapi/gemini-3.1-flash-lite:medium  level=4 success=0 cps=null cost=96500 capacity=unknown ctx=1000000 maxOut=65500 claim=trade-off
     evidence bench-2026-11-21:cliproxyapi/gemini-3.1-flash-lite:medium; pinned missing harnessVersion, modelVersion, benchmarkVersion
  #4 cliproxyapi/gemini-3.5-flash-lite:medium  level=4 success=0 cps=null cost=132600 capacity=unknown ctx=1000000 maxOut=65500 claim=trade-off
     evidence bench-2026-11-21:cliproxyapi/gemini-3.5-flash-lite:medium; pinned missing harnessVersion, modelVersion, benchmarkVersion
  #5 cliproxyapi/gemini-3-flash:medium  level=4 success=0 cps=null cost=193000 capacity=unknown ctx=1000000 maxOut=65500 claim=policy
     evidence bench-2026-11-21:cliproxyapi/gemini-3-flash:medium; pinned missing harnessVersion, modelVersion, benchmarkVersion
  #6 cliproxyapi/gemini-3.8-flash-tiered:medium  level=4 success=0 cps=null cost=null capacity=unknown ctx=1000000 maxOut=65500 claim=policy
     evidence bench-2026-11-21:cliproxyapi/gemini-3.8-flash-tiered:medium; pinned missing harnessVersion, modelVersion, benchmarkVersion
explanation  cliproxyapi/gpt-6-luna:medium for developer. Floors met (272000/128000/medium), capacity unknown, evidence 4 (bench-2026-11-21:cliproxyapi/gpt-6-luna:medium). Requested medium, assigned medium (next declared level up from [low, medium, high, xhigh, max]).
  - eligibility:effort_level_unrecognized  x8  cliproxyapi/gpt-5.6-sol:medium, cliproxyapi/gpt-5.6-terra:medium, cliproxyapi/gpt-6-astra:medium, ...
  - eligibility:min_context  x1  cliproxyapi/gpt-oss-120b-medium:medium
  - eligibility:min_effort  x2  cliproxyapi/claude-opus-4-6-thinking, cliproxyapi/claude-sonnet-4-6
  - eligibility:min_output  x17  cliproxyapi/beam-free:medium, cliproxyapi/deepseek-v4-pro:medium, cliproxyapi/deepseek-v4.1-flash:medium, ...
  - shape:not_pi_listed  x3  cliproxyapi/codex-auto-review:medium, cliproxyapi/gemini-3.8-flash-high:medium, cliproxyapi/gpt-6-chat-thinking:medium
verdict      assigned: cliproxyapi/gpt-6-luna:medium

summary  roles=1 assigned=1 insufficient=0 capacity-blocked=0 unroutable=0
```

Reading of that output:

- `cliproxyapi/gpt-6-luna:medium` is the assignment. It is live, its runtime context is
  272000 and its max output is 128000, so both floors are met, and `medium` is a declared
  level of the route, equal to the requested effort.
- Its only in-scope row is `bench-2026-11-21:cliproxyapi/gpt-6-luna:medium`, level 4, `code`
  task passed (`success=10000`). The line `pinned missing harnessVersion, modelVersion,
  benchmarkVersion` records what is genuinely absent: route and effort are pinned, the other
  three fields are not, so the assignment is provisional on them.
- Capacity is `unknown`, not `pass`. The cost key 36200 is still computed from the published
  price over the #87 upper-bound estimate.
- `cliproxyapi/gpt-5.6-luna:medium` has the same success and context but costs 77200, so
  `gpt-6-luna` dominates it. The four Gemini rows pass no `code` task (`success=0`) and rank
  below both GPT rows despite their larger context.
- Eight routes fail `effort_level_unrecognized` because the catalog declares `ultra`, a level
  outside the fixed ladder. They are reported in the why-not groups, not silently dropped.

Verdict: `assigned`.

## 6. Worked example B: evidence does not suffice

Target: role `reviewer`, task class `review`, floors from `threshold-policy.json`: context
200000, output 32768, effort `high`, needsReasoning true.

`node scripts/rank-check.mjs --role reviewer`:

```
universe  catalog 37, listed 127, gap 106 (listed routes with no catalog row)
evidence census  probe 159 rows: all level 4 (route and effort pinned); 8 use an effort outside the fixed ladder and cannot be assigned. Official 26 rows: all level 2 (no route, and effort unknown or not the only pin).
== reviewer  task=review  floors=200000/32768/high  reasoning=yes
current  cliproxyapi/gpt-5.6-sol:high  evaluable=yes
eligibility  31 excluded, 6 eligible
shape        0 excluded, 6 verified
capacity     0 blocked
evidence     6 insufficient, 0 sufficient
ordering     0 ranked
  - eligibility:effort_level_unrecognized  x8  cliproxyapi/gpt-5.6-sol:high, cliproxyapi/gpt-5.6-terra:high, cliproxyapi/gpt-6-astra:high, ...
  - eligibility:min_context  x1  cliproxyapi/gpt-oss-120b-medium:high
  - eligibility:min_effort  x2  cliproxyapi/claude-opus-4-6-thinking, cliproxyapi/claude-sonnet-4-6
  - eligibility:min_output  x17  cliproxyapi/beam-free:high, cliproxyapi/deepseek-v4-pro:high, cliproxyapi/deepseek-v4.1-flash:high, ...
  - eligibility:needs_reasoning_unsupported  x16  cliproxyapi/beam-free:high, cliproxyapi/claude-opus-4-6-thinking, cliproxyapi/claude-sonnet-4-6, ...
  - evidence:needs_reasoning_unverified  x6  cliproxyapi/gemini-3-flash:high, cliproxyapi/gemini-3.1-flash-lite:high, cliproxyapi/gemini-3.5-flash-lite:high, ...
missing      delivery x6
verdict      insufficient evidence. Missing rows: 6.

summary  roles=1 assigned=0 insufficient=1 capacity-blocked=0 unroutable=0
```

Reading of that output:

- Six routes reach the evidence stage. All six are rejected only for
  `needs_reasoning_unverified`, never for `evidence_insufficient`: the delivery facet has no
  rows, because the probe records the effort it requested, not the effort the backend
  applied.
- The verdict is the exact sentence `insufficient evidence. Missing rows: 6.` The report
  does not fall back to the cheapest route, the current route or the most expensive one.
- The current assignment `cliproxyapi/gpt-5.6-sol:high` is annotated (`evaluable=yes`) and is
  not turned into a recommendation.
- The 26 official benchmark rows are level 2 and never enter the six: they have no route and
  no single pinned effort. Only the 159 probe rows, all level 4, can be in scope.

Verdict: `insufficient evidence`.

## 7. Determinism requirements

1. No LLM call, no clock read, no randomness, no network at ranking time. Time enters only as
   the `date` of an input row, and the peak price is applied unconditionally precisely because
   the clock is not read.
2. Canonical input: rows sorted by route (and evidence by `id`) before any stage. No stage
   iterates an object's keys or a set in insertion order.
3. Integer arithmetic only (section 2). Ratios are compared by cross multiplication, never as
   floats. A decimal with more than 6 places is rejected, not rounded.
4. The effort ladder is a fixed array. An unrecognized level fails closed.
5. Total order: the final key includes the route string, so distinct candidates never tie,
   and the comparator is a pure function returning -1, 0 or 1 from the key tuple. Equal keys
   imply equal routes.
6. Equal input, equal output: the report is a function of (catalog, listed, role, evidence,
   allowance, usage, policy version). The same inputs must produce a byte-identical report
   except for the `generatedAt` field, which is the only clock value and lives outside every
   ranked field. `input_digest` is a sha256 over the canonicalized inputs and is printed so
   two runs can be compared.
7. Absent values never coerce to 0: they sort last and are printed as `null`.
8. The candidate array in the output is sorted; nothing depends on discovery order.

## 8. Output schema

`schema: pi-model-fit/recommendation@1`. Every field is required; unknown values are
`null`, never omitted.

```json
{
  "schema": "pi-model-fit/recommendation@1",
  "generatedAt": "2026-12-08T20:00:00Z",
  "inputDigest": "sha256:...",
  "policy": { "version": "P-ORDER@1", "ladder": ["off","minimal","low","medium","high","xhigh","max"],
              "hardStopBps": 8000, "warnBps": 5000, "mode": "policy" },
  "target": {
    "role": "developer", "taskClass": "bounded-implementation",
    "floors": { "context": 200000, "output": 32768, "effort": "medium", "needsReasoning": false },
    "preferences": { "preferredOutput": 64000 }
  },
  "current": { "route": "cliproxyapi/gpt-5.6-sol", "effort": "high", "evaluable": true, "why": null },
  "verdict": "assigned",
  "reason": null,
  "assignment": {
    "route": "cliproxyapi/gpt-6-luna", "effort": "medium", "effortRequested": "medium",
    "effortRule": "next-declared-level-up",
    "evidenceLevel": 4, "comparisonState": "ordered", "capacityState": "unknown",
    "provisional": true,
    "explanation": "cliproxyapi/gpt-6-luna:medium for developer. Floors met (272000/128000/medium), capacity unknown, evidence 4 (bench-2026-11-21:cliproxyapi/gpt-6-luna:medium). Requested medium, assigned medium (next declared level up from [low, medium, high, xhigh, max])."
  },
  "ranked": [
    { "rank": 1, "route": "cliproxyapi/gpt-6-luna", "effort": "medium",
      "keys": { "evidenceLevel": 4, "successBps": 10000, "costPerSuccessMicro": 36200,
                "costHighMicro": 36200, "ctx": 272000, "maxOut": 128000 },
      "claim": "dominant" },
    { "rank": 2, "route": "cliproxyapi/gpt-5.6-luna", "effort": "medium",
      "keys": { "evidenceLevel": 4, "successBps": 10000, "costPerSuccessMicro": 77200,
                "costHighMicro": 77200, "ctx": 272000, "maxOut": 128000 },
      "claim": "dominant" },
    { "rank": 3, "route": "cliproxyapi/gemini-3.1-flash-lite", "effort": "medium",
      "keys": { "evidenceLevel": 4, "successBps": 0, "costPerSuccessMicro": null,
                "costHighMicro": 96500, "ctx": 1000000, "maxOut": 65500 },
      "claim": "trade-off" },
    { "rank": 4, "route": "cliproxyapi/gemini-3.5-flash-lite", "effort": "medium",
      "keys": { "evidenceLevel": 4, "successBps": 0, "costPerSuccessMicro": null,
                "costHighMicro": 132600, "ctx": 1000000, "maxOut": 65500 },
      "claim": "trade-off" },
    { "rank": 5, "route": "cliproxyapi/gemini-3-flash", "effort": "medium",
      "keys": { "evidenceLevel": 4, "successBps": 0, "costPerSuccessMicro": null,
                "costHighMicro": 193000, "ctx": 1000000, "maxOut": 65500 },
      "claim": "policy" },
    { "rank": 6, "route": "cliproxyapi/gemini-3.8-flash-tiered", "effort": "medium",
      "keys": { "evidenceLevel": 4, "successBps": 0, "costPerSuccessMicro": null,
                "costHighMicro": null, "ctx": 1000000, "maxOut": 65500 },
      "claim": "policy" }
  ],
  "candidates": [
    { "route": "cliproxyapi/gpt-6-luna", "rank": 1, "state": "assigned", "stageFailed": null, "whyNot": [] },
    { "route": "cliproxyapi/gpt-5.6-luna", "rank": 2, "state": "ranked", "stageFailed": null, "whyNot": [] },
    { "route": "cliproxyapi/codex-auto-review", "rank": null, "state": "excluded", "stageFailed": "shape",
      "whyNot": [ { "code": "not_pi_listed", "observed": "cliproxyapi/codex-auto-review", "required": "listed" } ] }
  ],
  "missingRows": [],
  "counts": { "catalog": 37, "listed": 127, "universeGap": 106, "eligibility": 28, "shape": 3, "capacity": 0, "evidence": 0, "ranked": 6 },
  "state": "complete-with-unknowns",
  "notes": [
    "peak price applied: no clock is read at ranking time",
    "pinned missing for every probe row: harnessVersion, modelVersion, benchmarkVersion",
    "capacity unknown: no published monthly allowance for the billing domain"
  ]
}
```

Field notes:

- `verdict` is one of `assigned`, `insufficient-evidence`, `unroutable`,
  `capacity-blocked`, `disputed`, `invalid-input`.
- `state` is one of `complete`, `complete-with-unknowns`, `incomplete`, `failed`, in the
  sense of the refresh record of #89.
- `candidates[].whyNot[]` uses a closed code vocabulary: `min_context`, `min_output`,
  `min_effort`, `needs_reasoning_unsupported`, `needs_reasoning_unverified`,
  `effort_level_unrecognized`, `effort_levels_unknown`, `not_pi_listed`,
  `maxout_equals_context`, `capacity_exceeded`, `capacity_unknown`, `evidence_insufficient`,
  `evidence_route_mismatch`, `evidence_task_mismatch`, `evidence_pinned_mismatch`,
  `evidence_superseded`, `evidence_disputed`, `evidence_contradicted`, `price_unknown`.
- `missingRows[]` entries have the shape
  `{ "route": "...", "taskClass": "...", "effortMin": "high", "minConfidence": 3,
     "pinned": { "harness": "pi", "harnessVersion": "1.8.0" }, "facet": "capability" }`.

## 9. Failure modes and what each prints

| Failure | Verdict | Printed |
| --- | --- | --- |
| No route meets a floor | `unroutable` | `unroutable: no route meets floor <field>=<required> for role <role>; <n> routes failed at <code>` |
| Role absent from threshold-policy | `unroutable` | `unroutable: role <role> has no floors (unroutable by policy)` |
| No route survives shape checks | `unroutable` | `unroutable: 0 routes verified; <n> not_pi_listed, <m> maxout_equals_context, <k> effort_levels_unknown` |
| Every verified route over the hard stop | `capacity-blocked` | `capacity blocked: <route> cost_high <x> micro-USD > hard stop <y> micro-USD (80% of <window> window allowance)` |
| Allowance not published or not recorded | `assigned` (provisional) | `capacity unknown for <route>: no published allowance; assignment provisional, retain current route unless a better-evidenced candidate exists` |
| No candidate has sufficient evidence | `insufficient-evidence` | `insufficient evidence. Missing rows: <n>.` plus the enumerated `missingRows` |
| Two primary rows disagree | `disputed` | `disputed: <route> <metric> has <a> from <src1> and <b> from <src2>; ranking withheld until reproduced` |
| Evidence row from another harness version | (row excluded) | `superseded: <row id> harness <v> != live <v>` |
| Evidence row from another route | (row excluded) | `route_mismatch: <row id> on <route A>, candidate <route B>` |
| Malformed input (missing ctx, >6 decimal price) | `invalid-input` | `invalid input: <row> <field> <problem>` |
| Current route not evaluable | (annotation) | `current: not evaluable: effort_levels_unknown` |

The `insufficient evidence` sentence is exact (#83): lowercase, no ellipsis, followed by the
count and the rows. A run that prints anything else in that state is a defect.

## 10. Necessarily unknown

These have no source and the algorithm must not invent them:

- Delivered effort per route on the live harness. No endpoint reports clamping (#89 item 14).
- Remaining quota for every opaque plan (Codex, Anthropic, Antigravity). Not published
  (#89 items 1 to 3).
- The monthly USD allowance for `opencode-go` models absent from `plan-allowances.json`
  (for example `glm-5.3`, `muse-spark-1.2-contributor`, `hy4`). The vendor page may publish
  them; the local record does not carry them.
- `n`, benchmark version and effort for the AA and llmbenchmark rows in
  `model-observations.json`.
- The harness version of the 2026-11-21 live probe.
- Success rate and latency at a pinned effort for any live route: no row exists.
- Whether a peak multiplier is active at ranking time: no clock is read, so the worst case is
  assumed.

## 11. Sources

| Source | Type | Used for | Confidence |
| --- | --- | --- | --- |
| `node scripts/catalog.mjs --json` (run 2026-12-08) | local command | 80 rows, ctx, maxOut, prices, levels | artifact-backed |
| `pi --list-models` (run 2026-12-08) | local command | 127 live routes | artifact-backed |
| `node scripts/inventory.mjs --json` (run 2026-12-08) | local command | 21 roles, 5 evaluable | artifact-backed |
| `node scripts/usage.mjs --table` (run 2026-12-08) | local command | observed usage per route | measured |
| `references/threshold-policy.json` | registry | floors | shipped policy |
| `references/plan-allowances.json` | registry | allowances, peak prices | artifact-backed memory |
| `references/model-observations.json` | registry | capability rows | measured, per-row caveats |
| `references/comparison-canon.md` | decision record | route-scoped decisions, 2026-11-21 probe | mixed, per row |
| `references/research/2026-12-08-comparison-methodology.md` (#82) | prior artifact | row scope, dominance, forbidden comparisons | artifact-backed |
| `references/research/2026-12-08-evidence-confidence.md` (#83) | prior artifact | 4 levels, contradiction rule, exact sentence | artifact-backed |
| `references/research/2026-12-08-role-capability-schema.md` (#88) | prior artifact | floor vs preference, set membership | artifact-backed |
| `references/research/2026-12-08-token-capacity.md` (#85) | prior artifact | capacity as a function of mix, 80% stop | artifact-backed |
| `references/research/2026-12-08-token-estimation.md` (#87) | prior artifact | estimate range, block vs warn | artifact-backed |
| `references/research/2026-12-08-pricing-source-precedence.md` (#89) | prior artifact | precedence, $0 is not unlimited | artifact-backed |
| `references/research/2026-12-08-free-subq-route.md` | prior artifact | sparse ladders, next level up | artifact-backed |
| `references/benchmarks/2026-11-21/summary.json` | benchmark artifact | 159 probe rows, route and effort pinned | measured (level 4) |
| `references/gateway-sync/2026-11-21/catalog.json` | gateway snapshot | 37 routes, effort ladders, published prices | artifact-backed |
| `scripts/rank-check.mjs` (run 2026-12-08) | local script | stage counts, ordering, capacity arithmetic in sections 5 and 6 | artifact-backed (computed) |
