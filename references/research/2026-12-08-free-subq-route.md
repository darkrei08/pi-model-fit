# The free SubQ route and the sparse effort ladder

Wayfinder ticket #66, `darkrei08/pi-model-fit`. Evidence note on the free routes in the live catalog, prompted by the free `subq-savant-1.4-free` route.

Sources: `node scripts/catalog.mjs --json` (80 catalog rows, run 2026-12-08) and `node scripts/inventory.mjs` (live Pi listing, same date); OpenCode Go docs for the free-tier statement.

## The free SubQ route

Three executable routes, all zero-priced:

| Route | Context | Max out | Effort levels | Reasoning |
| --- | --- | --- | --- | --- |
| `opencode-go/subq-savant-1.4-free` | 4.2M | 4.2M | `low`, `high`, `max` | yes |
| `cliproxyapi/subq-savant-1.4-free` | 4.2M | 16.4K | `high` | yes |
| `cliproxyapi/go/subq-savant-1.4-free` | 4.2M | 16.4K | `high` | yes |

Catalog row: `{"provider":"opencode-go","id":"subq-savant-1.4-free","reasoning":true,"ctx":4194304,"maxOut":4194304,"in":0,"out":0,"cacheRead":0,"levels":["low","high","max"],"isNew":true}`.

Official status: OpenCode Go lists "SubQ Savant 1.4 Free: Free for a limited time" and, in the same page's privacy table, "Not ZDR". So the route is free, the free window is temporary, and the data is not zero-retention.

## Three defects in that row

1. **`maxOut` equals `ctx` (4.2M = 4.2M).** An output limit cannot equal the whole context window: the prompt needs room. This is a catalog artifact, so `maxOut` must not be used as a floor value until a real output limit is observed. The two `cliproxyapi` routes report 16.4K, which is the plausible value.
2. **No `medium` level.** The ladder is `low`, `high`, `max`. A role whose floor is `medium` cannot be satisfied literally here; the requirement is met by the next level up (`high`), never by rounding down to `low`.
3. **`max` is reachable on a free route.** The escalation note (#86) kept `xhigh`/`max` out of the ladder because no verified row shows a gain there. On this route `max` is the only level above `high`, so the ladder needs an explicit "next available level up" rule rather than an assumption that `high` exists everywhere.

## The larger finding: the effort ladder is sparse per route

Across the 80 catalog rows:

- **35** have a non-contiguous or empty ladder.
- **20** declare no levels at all (`iceman-contributor-free`, several gateway aliases).
- Only **35** declare `medium`; only **41** declare `low`.
- Ladders like `minimal`+`high`, `high`+`max`, or `max` alone are common: `claude-opus-4-6`, `claude-sonnet-4-6` and `kimi-k3` declare `max` only; `gpt-5.6-luna/sol/terra` declare `xhigh`, `max`, `minimal` and nothing between; `gemma-4-26b/31b` declare `minimal` and `high`.

Consequences:

- **A `min_effort` floor is a set-membership test, not a comparison.** `medium` is either declared or it is not; there is no ordering to clamp along unless the implementation defines one.
- **Pi's clamp direction is unknown** (#78): when `medium` is requested on a route that declares `low` and `high`, nothing in the local evidence says whether it becomes `low` or `high`. One of those silently under-delivers; the other silently over-charges.
- **A recommendation that says "use medium" is unverifiable on 45 of 80 routes** until the direction is settled.

## What the free routes are good for

- **Zero-cost evidence gathering**: a free route can produce the measurements #85 and #87 need (tokens per message, context growth, cache behaviour) without spending allowance.
- **Not a role assignment** until two things are true: the output limit is real, and the clamp direction for a requested level is known.
- **Not a data-safe default**: the Go privacy table marks this route "Not ZDR", so it must never receive private content by default.

## Uncertainty

- The 4.2M context is a catalog value, not an observed acceptance of a 4.2M prompt.
- The free window is time-limited and can end without notice; a recommendation that depends on it is dated evidence, not a stable fact.
- No inference was run on the route: every number above is catalog metadata.

## Downstream implications

- **#88**: `min_effort` must be recorded as a required level, with an explicit `escalate_up_only` rule and an `unroutable` outcome when the level is absent and no higher level exists.
- **#86**: the ladder needs "next available level up", not a fixed sequence.
- **#85/#87**: the free route is the measurement surface for the capacity work.
- **IMP-014**: the evidence record needs `levels_declared` and `max_out_source` (catalog vs observed).

## Sources

| Source | Type | Date |
| --- | --- | --- |
| `node scripts/catalog.mjs --json` | local catalog, 80 rows | 2026-12-08 |
| `node scripts/inventory.mjs` | live Pi listing | 2026-12-08 |
| https://opencode.ai/docs/console/go | official docs (free tier, privacy) | 2026-12-08 |
