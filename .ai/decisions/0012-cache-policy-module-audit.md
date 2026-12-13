# 0012 - cache-policy.mjs stays one module: D2 audit deferred a deepening (#199 track C)

Status: accepted (deferred decision), measured 2026-12-12 on dev @3f2a678 + #232 fix.

## Context

#199 track C asks whether cache-freshness ownership in
`scripts/lib/cache-policy.mjs` (220 lines, shared by selector, fit-intents,
command-registry, preflight) needs its own deepening pass. The D2 decision
rule (same method as #221, PR #240): implement a deepening only on concrete
evidence — duplicated behavior blocks (>= 2 instances) or a >1-caller seam
with divergent copies — extracted as a verbatim move under characterization
tests. Quota/freshness semantics are frozen (SYS-01/SYS-02/#226): any change
beyond a verbatim move is out of bounds for this audit.

## Audit measurements (grep over scripts/**, 2026-12-12)

Exports: 8 (`LIVE_AVAILABILITY_TTL_MS`, `CACHE_CLASSES`,
`INVALIDATION_REASONS`, `classifyCacheClass`, `ttlForClass`,
`assessFreshness`, `assessCacheFreshness` alias, `quotaEntryFresh`).

Production callers: 2 of 8 exports have code callers (assessFreshness, quotaEntryFresh); a third (LIVE_AVAILABILITY_TTL_MS) appears only in a comment.

| Export | Prod files (refs) | Test files (refs) |
| --- | --- | --- |
| `assessFreshness` | 5: cache-audit.mjs (2), inventory-snapshot.mjs (2), fit-intents.mjs (3), selector.mjs (4), command-registry.mjs (5) | 2 (20) |
| `quotaEntryFresh` | 4: preflight.mjs (1, comment only), fit-intents.mjs (1, comment only), quota-verdict.mjs (3), selector.mjs (5); indirect: quota-move.mjs via selector `quotaFresh` alias | 1 (8) |
| `LIVE_AVAILABILITY_TTL_MS` | 1: command-registry.mjs (1) | 1 (2) |
| `classifyCacheClass`, `ttlForClass` | 0 | 1 (3 each) |
| `CACHE_CLASSES`, `INVALIDATION_REASONS` | 0 | 1 (2 each) |
| `assessCacheFreshness` | 0 | 0 |

Coupling: exactly one import, `DEFAULT_TTL_MS` from `../preflight.mjs`
(cache-policy.mjs:44). Zero env reads, zero fs, zero locks — the module is
pure. That single import is also load-bearing: it is why preflight cannot
import back (see duplication below).

Duplication instances found: exactly one divergent copy.

- `isFreshlyExhausted` (preflight.mjs:125-135) replicates the
  `quotaEntryFresh` marker chain (cache-policy.mjs:209-220: stale gate,
  reusable/fresh false gates, freshness-object gate, then
  reusable/fresh/acquired/sameOperation/freshness-true/caller-flag) with
  two divergences: an exhaustion precondition is prepended, and the
  `entry.stale === true` gate is absent. The copy is deliberate and
  documented in-source (preflight.mjs:123-124, pinned by preflight.test.mjs
  via `buildFailoverMatrix`): importing cache-policy would close the cycle
  cache-policy -> preflight (`DEFAULT_TTL_MS`) and
  quota -> inventory-snapshot -> preflight (:104).

This is a genuine >1-caller seam with a divergent copy (`quotaEntryFresh`
serves selector gate 7, quota-verdict, and the fit-intents adapter; the
preflight replica serves the failover matrix). It still cannot be a
verbatim-move extraction under the frozen-semantics rule: adopting
`quotaEntryFresh` in preflight would add the `stale === true` gate to
`isFreshlyExhausted` (a verdict change in the stale-entry +
caller-flag-true corner), and breaking the cycle requires moving
`DEFAULT_TTL_MS` out of preflight.mjs with a re-export, which changes the
preflight module graph. Both exceed a verbatim move.

No other duplication: `toMs` (cache-policy.mjs:109) has no verbatim twin in
production code; the pass/fail/unknown verdict constructors repeat across
fit-intents/quota-verdict/selector but are outside this module's ownership
and already unified behaviorally by the #210 differential tests.

Test seams: cache-policy.test.mjs 7 tests pin classification, TTL, and
`assessFreshness` branches; quota-wave5.test.mjs pins `quotaEntryFresh`
(8 refs); fit-intents.test.mjs and preflight.test.mjs pin the consumers.
All functions are pure with injected `now`, so every branch is reachable
hermetically.

## Decision

Deferred: cache-policy.mjs stays one pure module and `isFreshlyExhausted`
keeps its documented replica. The module is already deep: 8 exports, 5
production callers of `assessFreshness`, one import, no I/O. The single
divergent copy is blocked by an import cycle and a frozen-semantics
boundary, not by missing extraction effort.

## Revisit triggers

- An operator/owner decision aligns the stale gate: either preflight's
  replica gains `stale === true` (then dedup becomes verbatim-able after a
  `DEFAULT_TTL_MS` move) or the divergence is declared intentional contract
  and pinned by a dedicated differential test.
- `DEFAULT_TTL_MS` moves to a leaf module (breaking the cycle), making
  preflight -> cache-policy importable.
- A third copy of the freshness marker chain appears in production code.
- `assessCacheFreshness` (0 refs) gains a caller, or the alias is removed
  as dead surface in a separately approved cleanup.

## Consequences

No code change from D2 for this module. Any future proposal to dedup
`isFreshlyExhausted` must first settle the stale-gate alignment question
above; file size (220 lines) is not evidence.
