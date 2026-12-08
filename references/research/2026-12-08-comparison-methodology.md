# Model-effort comparison methodology

Wayfinder ticket #82 of map #66, `darkrei08/pi-model-fit`.

Inputs: #75 (row schema, evidence classes), #78 (effort labels per family, two silent clamps), #80 (only gpt-5 on Aider has verified per-effort rows), #81 (a harness can silently under-deliver effort).

## The unit of evidence is a row, not a model

A row is one measured configuration:

```
{ model, model_version, effort_selected, effort_delivered, harness, harness_version,
  benchmark, benchmark_version, task_class, route, success, n, tokens_in, tokens_out,
  cost_usd, latency_s, measured_at, source_url, confidence }
```

`model` alone never identifies a configuration. Two rows that differ in any pinned field describe different things, and a table that drops a field is a table that silently merges them.

## Pinned variables

Every row pins, or explicitly marks `unknown`:

1. `model` and `model_version` (an alias is not a version).
2. `effort_selected` as the label the user chose, plus `effort_delivered` when the harness or backend exposes it.
3. `harness` and `harness_version` (Aider 0.86.2 is not Aider 0.90).
4. `benchmark` and `benchmark_version` (a benchmark name without a version is ambiguous).
5. `task_class` (what the task exercises: code edit, multi-file refactor, review, tool use).
6. `route` (API key versus subscription/OAuth), because the same model can be metered differently.
7. `measured_at` (a date, because providers change models and limits under the same id).
8. Sampling and reasoning settings when published; `unknown` otherwise, never assumed default.

## Mergeable vs comparable

- **Mergeable**: same model, version, effort selected and delivered, harness and version, benchmark and version, task class and route. Only then may rows from different sources be pooled, and pooling must keep `n` and the per-source values.
- **Comparable**: the same fields except effort, with everything else identical. This is the only case where an effort delta is legitimate.
- **Not comparable**: everything else. Different harnesses, benchmark versions, routes or model versions are separate experiments that may be cited side by side but never subtracted from each other.

## Cost and latency normalization

- Cost per successful task: `cost_per_success = total_cost / successes` (not `cost / attempts`). Failed attempts are part of the cost of getting one success.
- Marginal cost of an effort step: `(cost_e2 - cost_e1) / (success_e2 - success_e1)`. If the denominator is zero or negative, the step is `no gain` or `regression`, never "worth it".
- Effective cost with retries: add the expected retry cost `p_fail / p_success * cost_per_attempt` when the harness retries.
- Latency: report `p50` and `p95` of wall-clock per successful task, never per HTTP request. Reasoning time is part of the task, and a fast first token can hide a long think.
- Token counts: never compare tokens across providers. Different tokenizers make the same text a different number, so tokens are only comparable within one provider and harness.

## Effective-effort uncertainty

`effort_selected` is what the user asked for; `effort_delivered` is what the backend applied. The methodology records:

- `delivery: verified` when the response echoes the level or the request shape is inspected.
- `delivery: clamped` when a known gateway or harness limit applies (see #78).
- `delivery: unknown` by default.

A row with `delivery: unknown` is ranked as the interval `[score at the floor the harness enforces, score at the selected level]`, never as a point estimate. A recommendation that depends on the difference between two efforts is only allowed when both rows are `verified`.

## Ranking rule

- **Dominance**: A dominates B when `success_A >= success_B`, `cost_A <= cost_B` and `latency_A <= latency_B`, with at least one strict. Only dominance produces "use A over B".
- **Trade-off**: otherwise state the exchange explicitly (for example `+5.4 points for +$7.32`).
- **Insufficient evidence**: when no row exists at the required confidence, the output is that sentence plus what evidence would settle it. It is not a guess and not a ranking of aliases.

## Forbidden comparisons

1. An aggregate leaderboard row treated as an effort row of the same model.
2. A success rate from one harness subtracted from another.
3. Cost per attempt compared with cost per success.
4. Token counts across providers.
5. An estimated value placed in a measured column.
6. A model ranked against itself at two efforts when `delivery` is `unknown`.
7. A recommendation that cites a source without a version and date.
8. Pooling rows without keeping `n`.

## Worked example: gpt-5 on Aider polyglot

| Effort | Success | Cost | Marginal cost per point |
| --- | --- | --- | --- |
| low | 81.3% | $10.37 | - |
| medium | 86.7% | $17.69 | $7.32 / 5.4 = $1.36 |
| high | 88.0% | $29.08 | $11.39 / 1.3 = $8.76 |

All three rows are mergeable (same model, harness, benchmark). Dominance: none. Trade-off: high costs 6.4 times more per marginal point than medium. Latency and tokens are `unknown`, so they cannot break the tie.

## Downstream implications

- **WF-018 / #83**: this methodology defines what a row must contain before a confidence level can be assigned.
- **IMP-014**: the evidence record needs `effort_delivered`, `delivery`, `harness_version`, `route`, `n` and `measured_at`.
- **WF-025**: capacity estimation consumes `cost_per_success`, not list price.

## Sources

- #75 research note: `references/research/2026-12-08-model-selection-methodologies.md`.
- #78 research note: `references/research/2026-12-08-native-reasoning-controls.md`.
- #80 research note: `references/research/2026-12-08-effort-matched-benchmarks.md`.
- #81 research note: `references/research/2026-12-08-community-evidence.md`.
