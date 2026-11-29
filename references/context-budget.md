# Context Budget, Reserve Tuning and Proactive Compaction

Treat model context and output token limits as finite, measurable runtime constraints. Measure effective limits for the exact `provider/model` before recommending a model for an agent role; never infer limits from marketing names or upstream family claims.

## Compaction Ownership

Compaction belongs to the runtime, not to this skill. The Pi runtime and the `@router-for-me/pi-cliproxyapi-provider` extension own the trigger, the reserve, the message-history rewrite and the WebSocket reset; this repository only computes and documents the numbers, so a recommendation states the reserve a role needs and never claims that anything here compacts, schedules or verifies a session. An operator who observes a missing or mistimed compaction raises it against the runtime, not against these references.

## Core Formula and Compaction Trigger

For runtimes running Pi or `@router-for-me/pi-cliproxyapi-provider`, automatic proactive compaction triggers when:

```text
contextTokens > contextWindow - reserveTokens
```

- `contextWindow` ($C$): The effective context window recognized by the provider or gateway.
- `reserveTokens`: Buffer reserved for model generation and safety headroom (default: 16,384 tokens).
- `maxTokens` / `max-out`: Maximum output tokens the model can generate in a single turn.

The effective trigger percentage $p$ varies directly with context window size when `reserveTokens` is fixed. The shipped reserve floor and trigger targets are defined once in `references/threshold-policy.json`; compute the trigger values from that policy instead of copying numbers into this document.

## Reserve Tuning Rules (vekexasia Best Practices)

1. **Calculate reserve from desired trigger percentage**:
   For a desired trigger percentage $p$ from `references/threshold-policy.json` (long, tool-heavy sessions use the policy target and floor):
   $$\text{reserveTokens} = C - \lfloor p \times C \rfloor$$
2. **Floor Constraint**:
   Always keep $\text{reserveTokens} \ge \max(\text{maxTokens}, \text{defaults.reserveFloor})$. The value is defined in `references/threshold-policy.json`. A reserve smaller than `maxTokens` risks context overflow during large generations.
3. **Gateway Authority**:
   For gateways such as CLIProxyAPI (`cliproxyapi/*`), the gateway's model catalog and configured limits are authoritative. Upstream models may claim 2M tokens, but if the gateway or provider extension registers 272K or 1M, 272K or 1M is the hard runtime limit.
4. **Output Budget Matching**:
   Models whose `max-out` is below the role threshold in `references/threshold-policy.json` must not be assigned to roles generating extensive code, deep diffs, or comprehensive test suites. Prefer a route that meets the role's `preferredOutput` when the exact catalog exposes it.
5. **WebSocket / State Invalidation**:
   In CLIProxyAPI, Codex context is stateful across WebSockets. When compaction occurs, the client message history is rewritten and the underlying WebSocket session is reset to prevent stale server-side cache amplification.

## Role Context Thresholds

Role-specific context and output values are defined in `references/threshold-policy.json` under `roles` with fallbacks under `defaults`. Read that file before evaluating a route; do not copy values into this document.

The policy keeps local orchestration limits separate from model capability recommendations. Reports print below-threshold cells as `ADVISORY`, never `FAIL`, and keep entitlement, inference and quota gates separate.
