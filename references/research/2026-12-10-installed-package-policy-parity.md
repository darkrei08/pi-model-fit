# Repository vs installed-package context policy

Date: 2026-12-10
Repo state: `dev` after `d22806e` and `7fd7271`
Question: why did the same machine produce 12 advisories from a source checkout and 42 from the
installed npm package?

## Cause

`scripts/context-policy.mjs` read two metadata sources. The dated
`references/gateway-sync/<date>/catalog.json` carried exact windows, and the inventory
(`pi --list-models`) carried the runtime's rounded display. The catalog wins where it has the
route, so a source checkout derived from exact values while `package.json`'s
`!references/gateway-sync/**` exclusion left an installed package with the rounded ones alone.

## Row-level differences (same inventory, 2026-12-10)

| Route | Catalog (exact) | Inventory display | Parsed | Difference |
| --- | --- | --- | --- | --- |
| `cliproxyapi/go/subq-savant-1.4-free` | 4194304 | `4.2M` | 4200000 | +5696 |
| `cliproxyapi/kimi-k3` | 1048576 | `1.0M` | 1000000 | -48576 |
| `cliproxyapi/go/kimi-k3.1-pro` | 1048576 | `1.0M` | 1000000 | -48576 |
| `cliproxyapi/go/grok-4.7` | 500000 | `500K` | 500000 | 0 |

The arithmetic: `4200000 - 4194304 = 5696` and `1048576 - 1000000 = 48576`. The display is a
decimal rendering with one decimal digit and trimmed trailing zeros, so `1000000` prints `1M`
while `1048576` prints `1.0M`. Two values that differ by less than the displayed precision stay
indistinguishable (`16384` and `16400` both print `16.4K`).

The subq output column is a third value: an earlier catalog read reported `maxTokens: 16384`
while the runtime registry reports the whole window. They are different sources (a cached
provider response versus the registered model), not an arithmetic error.

## Metadata vocabulary

| Term | Value for `kimi-k3` | Source |
| --- | --- | --- |
| Vendor-advertised window | 1048576 | provider price catalog in the gateway snapshot |
| Gateway catalog window | 1048576 | `/v1/models?client_version=pi` |
| Runtime-registered window | 1048576 | Pi model registry (what compaction uses) |
| Human-readable window | `1.0M` | `pi --list-models` |
| Effective operational context | 276000 | local policy target trigger |
| Maximum generation limit | 1048576 | vendor claim, unusable at the window |

## Decision

The policy reads the inventory alone, and reads its display as an interval instead of a point.
Exact values are only available where the catalog ships, so preferring them made the policy
depend on how the skill was installed. The runtime display is the one evidence present in both
environments, and `formatTokenCount` in `pi-coding-agent/dist/cli/list-models.js` is verified:

```js
if (count >= 1_000_000) { const m = count / 1e6; return m % 1 === 0 ? `${m}M` : `${m.toFixed(1)}M`; }
```

A whole multiple of the unit is printed exactly (`1M` is 1000000); anything else keeps one
decimal (`1.0M` is `[950000, 1050000)`). The policy therefore takes the upper bound for the
window and the reserve, which guarantees `trueWindow - reserve <= 276000` for every window the
display could mean, and the lower bound when judging whether an installed reserve is unsafe.

Worked example, the reported failure: `1.0M` means at most 1050000, so reserve is
`1050000 - 276000 = 774000`; for the real 1048576 window the runtime trigger is `274576`,
below both the 276000 target and the 300000 ceiling. `4.2M` means at most 4250000, reserve
`3974000`, trigger `220304` for the real 4194304 window. The required reserve to stay under the
ceiling was 748576, and 774000 is above it.

Rejected alternatives:

- **Bundle a normalized metadata artifact.** It would restore exactness in both environments,
  but redistributing vendor-derived limits is the open decision in #62. Not done without that
  decision.
- **Read `~/.pi/agent/models-store.json` or `cliproxyapi-models.json`.** Exact, but undocumented
  private runtime files: an unsupported dependency on Pi internals.
- **Call the gateway directly.** `/v1/models` answers 401 without the API key held in
  `cliproxyapi.json`; a policy script has no business reading a credential.

## Consequence and residual risk

The reserve is at most one display half-step (50000 for `M`, 50 for `K`) larger than the exact
optimum: 774000 instead of 772576 for a 1048576 window. That over-reserves, so compaction can
happen slightly earlier than the exact value would allow, never later than the target. The
reported failure (reserve 724000, trigger 324576) is gone.

### Efficiency cost of conservative rounding

SubQ, the widest interval in the fleet: true window 4194304, display `4.2M`, upper bound
4250000, reserve 3974000, effective trigger 220304 against a desired 276000. The 55696 lost
tokens are a 20.18% reduction of the operational context available before compaction.

That is a real cost, not a rounding detail: for a fixed workload the session compacts roughly
every 220K prompt tokens instead of every 276K, so a long-running workload pays about 20% more
compaction cycles on this route. It is accepted because the alternative is a trigger that can
exceed the window the route actually has, and the exact value (4194304 - 276000 = 3918304) is
only reachable from exact runtime metadata. Where a reliable exact source exists, prefer it;
the bounds stay the safe fallback. On the common `1.0M` display the loss is smaller: reserve
774000 against the exact 772576, a 1424-token over-reserve.

Residual: the reserve is a compaction threshold, not an absolute prompt guarantee. A single
large tool result can push the prompt past the threshold before the next compaction opportunity;
that is Pi core's behaviour and is documented in `references/context-budget.md`.

## Not verified

- No live session was run to observe the trigger; the formula
  `shouldCompact(contextTokens, contextWindow, settings) = contextTokens > contextWindow - reserveTokens`
  is exact and the numbers are arithmetic.
- Whether Pi ever changes the display precision of `--list-models`.
