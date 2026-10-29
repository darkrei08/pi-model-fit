# Context Budget, Reserve Tuning and Proactive Compaction

Treat model context and output token limits as finite, measurable runtime constraints. Measure effective limits for the exact `provider/model` before recommending a model for an agent role; never infer limits from marketing names or upstream family claims.

## Per-candidate evaluation order

Run these checks in order for every candidate and report the numbers:

1. Read the effective `contextWindow` ($C$) and `maxTokens` (max output tokens) of the exact route; a gateway-registered limit wins over the upstream value.
2. Verify compaction trigger headroom: $\text{trigger} = C - \text{reserveTokens}$; the default reserve is 16,384 tokens.
3. Enforce the floor constraint: $\text{reserveTokens} \ge \max(\text{maxTokens}, 16384)$.
4. For long tool-heavy sessions, size the reserve for an 80–85% trigger: $\text{reserveTokens} = C - \lfloor p \times C \rfloor$.
5. Enforce the output floor for code generation, test authoring, and review (`developer`, `tests-expert`, `reviewer`), see Output Budget Matching below.

## Core Formula and Compaction Trigger

For runtimes running Pi or `@router-for-me/pi-cliproxyapi-provider`, automatic proactive compaction triggers when:

```text
contextTokens > contextWindow - reserveTokens
```

- `contextWindow` ($C$): The effective context window recognized by the provider or gateway.
- `reserveTokens`: Buffer reserved for model generation and safety headroom (default: 16,384 tokens).
- `maxTokens` / `max-out`: Maximum output tokens the model can generate in a single turn.

The effective trigger percentage $p$ varies directly with context window size when `reserveTokens` is fixed:

| Context Window ($C$) | Default Reserve (16,384) | Trigger Threshold | Trigger Percentage |
|---------------------:|-------------------------:|------------------:|-------------------:|
| 114,000 | 16,384 | 97,616 | 85.63% |
| 128,000 | 16,384 | 111,616 | 87.20% |
| 200,000 | 16,384 | 183,616 | 91.81% |
| 272,000 | 16,384 | 255,616 | 93.98% |
| 1,000,000 | 16,384 | 983,616 | 98.36% |

## Reserve Tuning Rules (vekexasia Best Practices)

1. **Calculate reserve from desired trigger percentage**:
   For a desired trigger percentage $p$ (e.g. 0.80–0.85 for long, tool-heavy sessions):
   $$\text{reserveTokens} = C - \lfloor p \times C \rfloor$$
2. **Floor Constraint**:
   Always keep $\text{reserveTokens} \ge \max(\text{maxTokens}, 16384)$. A reserve smaller than `maxTokens` risks context overflow during large generations.
3. **Gateway Authority**:
   For gateways such as CLIProxyAPI (`cliproxyapi/*`), the gateway's model catalog and configured limits are authoritative. Upstream models may claim 2M tokens, but if the gateway or provider extension registers 272K or 1M, 272K or 1M is the hard runtime limit.
4. **Output Budget Matching**:
   Models with small `max-out` (e.g. 8.2K on older models like `claude-3-5-haiku` or `claude-3-7-sonnet`) must not be assigned to roles generating extensive code, deep diffs, or comprehensive test suites (`developer`, `tests-expert`, `reviewer`). Assign models with $\ge 32\text{K}$ or $64\text{K}$ `max-out` instead.
5. **WebSocket / State Invalidation**:
   In CLIProxyAPI, Codex context is stateful across WebSockets. When compaction occurs, the client message history is rewritten and the underlying WebSocket session is reset to prevent stale server-side cache amplification.

## Role Context Thresholds

- **Researcher / Scout / Architect**: Context $\ge 200\text{K}$ (prefer 1M). Long exploratory turns read extensive files, git history, or web pages.
- **Developer / Tests-Expert**: Context $\ge 200\text{K}$, `max-out` $\ge 32\text{K}$ (prefer $64\text{K}$–$128\text{K}$). Needs headroom for multi-file edits and test generation.
- **Reviewer / Oracle / GGA**: Context $\ge 200\text{K}$, `max-out` $\ge 32\text{K}$, high reasoning depth.
- **Summarizer / Cheap-Model**: Context $\ge 128\text{K}$, optimized for fast token processing, low latency, and low unit cost.
