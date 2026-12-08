# Effective token capacity estimation

Wayfinder ticket #85 of map #66, `darkrei08/pi-model-fit`.

Question: how many effective tokens does a subscription or key actually provide per window, and how much margin must a reservation keep.

Inputs: #79 (window semantics), #78 (reasoning tokens are billed inside output, effort changes consumption), #80 (cost per point is not monotonic), #72/#77 (the gateway and Keeper expose usage, not capacity).

## What is measured and what is assumed

Measured (official sources, #79):

- OpenCode Go: the 5-hour limit is 20% of the monthly allowance and the window starts on first use; the weekly limit is 50% and resets Monday 00:00 UTC; the monthly allowance resets with the paid period. A model with a $15 monthly limit consumes 10% of the allowance for $1.50 of usage, and a model with a $60 limit consumes 10% for $6.
- Codex (ChatGPT plans): the plan allowance is shared between local and cloud; weekly limits may apply; per-model estimates are published as **message ranges** (Plus: GPT-6 Astra 5-45, GPT-6 Luna 350-3,000 per five hours). Credits extend usage.
- Antigravity: Pro/Ultra quota refreshed every five hours with a weekly cap; no token or dollar figure is published.
- Claude: a five-hour session from the first message and a fixed weekly reset; no token or dollar figure is published.

Assumed (labelled, not measured):

- Tokens per message per model.
- Cache hit rate and the cache discount.
- The share of output that is reasoning.
- The price ratio between input and output for a given route.

## The allowance is not a token count

Every subscription above meters a normalized unit, not tokens. The same 100% of allowance buys a different number of tokens depending on which model the request uses, because each model has its own dollar-equivalent limit and price. Therefore:

```
capacity_tokens(window) = sum over models m of  tokens_m
tokens_m               = dollars_m / price_m
constraint             = sum over models m of  dollars_m / limit_m = fraction_used
```

where `limit_m` is the dollar equivalent of 100% for model m alone (OpenCode Go publishes it per model) and `price_m` is that model's blended price per token.

For a mix with normalized share `s_m` (sum to 1) over a full window:

```
dollars_m      = s_m * limit_m
tokens_m       = s_m * limit_m / price_m
capacity_total = sum_m s_m * limit_m / price_m
```

This is why a plan cannot be described by one token number: capacity is a function of the mix.

## Effective cost per token

A token is not billed the same way depending on where it sits:

```
effective_cost_per_input_token  = p_in  * (1 - h * (1 - d_cache))
effective_cost_per_output_token = p_out * (1 + reason_share_extra)
```

- `h` = cache hit rate, `d_cache` = cached price as a fraction of input price.
- Reasoning tokens are output tokens billed at the output price, so a high effort raises the effective cost of every useful answer token, not only of the thinking step.
- Context growth: in a conversation of `n` turns where each turn adds `k` tokens, the total input billed is about `k * n * (n + 1) / 2`. Long-horizon runs therefore consume capacity quadratically in turns, which dominates any per-token price difference.

## Worked example 1: OpenCode Go, model mix

Structural facts from the docs: a $15-limit model and a $60-limit model each consume 10% of the allowance for $1.50 and $6 respectively.

Assume (illustrative, not measured prices) two models at $2/M and $8/M tokens, a 50/50 normalized mix, and a full month:

- Model A: `0.5 * $15 / $2 per M` = 3.75M tokens.
- Model B: `0.5 * $60 / $8 per M` = 3.75M tokens.
- Total: 7.5M tokens for the month, 1.5M for the 5-hour window (20%), 3.75M for the week (50%).

The example shows the mechanics, not the real plan: the actual mix and prices must be plugged in from the Go page and the local inventory.

## Worked example 2: Codex Plus

Official message ranges per five hours: GPT-6 Astra 5-45, GPT-6 Luna 350-3,000.

Assume (labelled) 15K tokens per average message:

- Astra: 75K to 675K tokens per window.
- Luna: 5.25M to 45M tokens per window.

The range is nine times wide, so the output is an order of magnitude, not a capacity. It is only usable to say that the same window is one to two orders smaller on Astra than on Luna.

## Claude and Antigravity

Neither publishes an allowance in tokens or dollars. Capacity can only be observed: record tokens used per task and the percentage reported by the provider's usage page, then fit `tokens ≈ a * percentage + b` from the observations. Until such observations exist, their capacity is `unknown`, and a reservation for them can only be conservative (one task at a time).

## Margin rule

A reservation is `estimate * (1 + m)` where `m` is justified by measured error, not by taste:

- With no measurements: `m` is `unknown`; the only defensible rule is a hard stop at 80% of the window and never treating the last 20% as usable.
- With at least 10 measured task runs: `m = 2 * (p95 of |actual / estimate - 1|)`.
- The margin must cover the estimate error, not the window variance: a window that resets is not a loss, a reservation that overruns the window is.

## What must be measured before a number is trusted

1. Tokens per message per model, for each routed model.
2. Cache hit rate per route.
3. Reasoning share of output per effort level.
4. Actual allowance consumed per task class (from the Keeper or the provider usage page).
5. The error distribution of the estimator against those observations.

## Uncertainty

- OpenCode Go: high confidence in the window fractions, low in the token count until prices and mix are measured.
- Codex: low confidence in any token figure (nine-times range).
- Claude and Antigravity: unknown, no public conversion.
- Cache and reasoning multipliers: assumed, not measured.

## Downstream implications

- **WF-026 (pre-execution token estimation)**: it must estimate per turn and include context growth, not only the prompt.
- **WF-027 (shared budget)**: reservations across several agents must use the 80% hard stop until error is measured.
- **IMP-005**: the quota record needs `allowance_unit`, `model_mix`, `price_source` and `estimate_error`.
- **Zero-cost policy (WF-034)**: a capacity estimate that consumes paid credits is not zero-cost, so overage use is a separate state from included allowance.

## Sources

- OpenCode Go docs: https://opencode.ai/docs/console/go (read 2026-12-08).
- Codex pricing: https://chatgpt.com/codex/pricing/ (read 2026-12-08).
- Antigravity plans: https://antigravity.google/docs/plans/ (read 2026-12-08).
- Claude usage limits: https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work (read 2026-12-08).
- Prior notes: #79 quota semantics, #78 native controls, #80 effort-matched benchmarks.
