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

The policy reads the inventory alone. Exact values are only available where the catalog ships,
so preferring them made the policy depend on how the skill was installed. The runtime display is
the one evidence present in both environments, it is what Pi core registered, and using it makes
the two environments produce the same policy from the same machine.

Rejected alternatives:

- **Bundle a normalized metadata artifact.** It would restore exactness in both environments,
  but redistributing vendor-derived limits is the open decision in #62. Not done without that
  decision.
- **Read `~/.pi/agent/models-store.json` or `cliproxyapi-models.json`.** Exact, but undocumented
  private runtime files: an unsupported dependency on Pi internals.
- **Call the gateway directly.** `/v1/models` answers 401 without the API key held in
  `cliproxyapi.json`; a policy script has no business reading a credential.

## Consequence and residual risk

For a `1.0M` route the installed reserve is 724000 instead of 772576, so the Pi-core trigger is
324576 rather than 276000. The window is still never exceeded (reserve covers generation), but
the local operational ceiling of 300000 prompt tokens is no longer implied by the reserve. That
ceiling is the separate concern of CP-04: it must be enforced by an absolute prompt-token cap,
not by a window-derived reserve.

## Not verified

- No live session was run to observe the trigger; the formula
  `shouldCompact(contextTokens, contextWindow, settings) = contextTokens > contextWindow - reserveTokens`
  is exact and the numbers are arithmetic.
- Whether Pi ever changes the display precision of `--list-models`.
