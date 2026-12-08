# Pre-execution token estimation

Wayfinder ticket #87 of map #66, `darkrei08/pi-model-fit`.

Question: before running a task, how is its token consumption estimated well enough to reserve capacity.

Inputs: #85 (capacity is a function of model mix; context grows quadratically; margin rules), #84 (`long-horizon-run` is the class that crosses windows), `references/context-budget.md` and `references/threshold-policy.json` (the shipped thresholds), #78 (reasoning bills as output).

## What is counted

```
tokens_total = tokens_static + tokens_growth + tokens_output

tokens_static = system_prompt + skills + tool_definitions + first_reads
tokens_growth = sum over turns t of (tool_result_t + new_context_t)
tokens_output = sum over turns t of (answer_t + reasoning_t)
```

- **`system_prompt`**: Pi's system prompt, plus the AGENTS.md chain, plus every loaded skill. This is the term operators underestimate: a session with several skills loaded carries tens of thousands of tokens before the first user turn.
- **`tool_definitions`**: the tools registered in the session, including MCP servers. Loading an MCP server adds its whole tool schema to every request.
- **`first_reads`**: the files, issues and diffs the task requires before editing.
- **`tool_result_t`**: command output, file contents, search results. Bounded by truncation but never free.
- **`new_context_t`**: the assistant's own edits and messages, which re-enter the next request.
- **`reasoning_t`**: billed as output on every provider (#78), and multiplied by the effort level.

## The growth term is the dominant one

Every turn resends the accumulated conversation. In a session of `n` turns where each turn adds `k` tokens:

```
billed_input ≈ k * n * (n + 1) / 2
```

For `k = 4K` and `n = 20`: about 840K input tokens billed, for a conversation that ends at 80K tokens of context. This is why a `long-horizon-run` consumes capacity out of proportion to its final context size, and why the estimate must be per turn, not per prompt.

## Worked estimate 1: bounded implementation

Inputs (assumed, labelled): system prompt and skills 12K, tools 8K, first reads 3 files at 2K = 6K, then 8 turns of 3K of tool results and edits, output 1K answer plus reasoning at medium.

- static: 26K
- growth: 8 turns averaging 3K, billed as `3K * 8 * 9 / 2` ≈ 108K input
- output: 8 × (1K + 2K reasoning) = 24K
- total billed: about 158K, peak context about 50K

Reservation: 158K against the window. Well inside one window for any plan.

## Worked estimate 2: long-horizon run

Inputs (assumed): static 26K, 60 turns of 5K, output 1K plus 6K reasoning at high.

- growth: `5K * 60 * 61 / 2` = 9.15M input tokens
- output: 60 × 7K = 420K
- total billed: about 9.6M tokens
- peak context: 26K + 300K = past the local ceiling of 300K, so compaction fires (trigger at 276K per `threshold-policy.json`)

Reservation: 9.6M tokens is several times a typical window (#85: OpenCode Go 5-hour = 20% of the month), so this class must be split, not reserved.

## Declared error

The estimate is a range, not a point:

```
estimate = [static + 0.5 * growth, static + 2 * growth] * (1 + m)
```

`m` from #85: with no measurements, no usable margin exists and the rule is a hard stop at 80% of the window; with at least 10 runs, `m = 2 * p95(|actual/estimate - 1|)`.

The error is declared next to the number, never implied. An estimate printed without its range is a guess wearing a decimal point.

## Block versus warn

- **Block the launch** when the estimate's upper bound exceeds the remaining window allowance (from #85), or when the peak context would exceed the model's `contextWindow` minus `reserveTokens` with no compaction available.
- **Warn** when the estimate exceeds half the remaining allowance, or when the class is `long-horizon-run` and no split plan exists.
- **Neither** for a task whose class is `ambiguous-request`: the estimate is not the problem there (#84).

## What the runtime already gives you

- Pi reports context usage and compaction thresholds at runtime; `node scripts/usage.mjs --table` reports tokens and API-equivalent cost per route over 5h/day/week/month from the local session logs, and explicitly reports effort as absent because it is not logged.
- `references/threshold-policy.json` carries the trigger target (0.85), the reserve floor (16,384), and the local orchestration ceiling (300,000 with a 276,000 trigger).
- The Keeper (#77) exposes per-window usage, not a capacity figure.

So the estimator does not have to predict everything: the post-hoc measurement already exists, and the estimate only has to be good enough to decide launch, split or ask.

## Uncertainty

- `system_prompt` and `tool_definitions` sizes are measurable per session but not published; the values above are illustrative.
- Cache hit rate changes billed input by a large factor (#85) and is not modelled here beyond a range.
- Reasoning share per effort is assumed, not measured.

## Downstream implications

- **WF-027 (shared budget)**: reservations use the upper bound, never the midpoint.
- **WF-025 / #85**: a `long-horizon-run` estimate above one window forces a split, not a larger reservation.
- **IMP-005**: the record needs `estimate_low`, `estimate_high`, `declared_error`, `decision` (launch/split/ask).

## Sources

- `references/context-budget.md`, `references/threshold-policy.json` (shipped thresholds, captured 2026-11-29).
- #85 note: capacity, margin rules, context growth.
- #84 note: classes and the split rule for long-horizon runs.
- #78 note: reasoning billed as output.
