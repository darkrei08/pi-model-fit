# 0013 - Context-policy drift (8 GPT routes) previewed; --apply deferred to operator (#199 Wave E)

## Context

Map #199 Track A records 8 drifted cliproxyapi/gpt-* routes between the
derived context policy and installed settings. Reconciling them is a
production settings mutation, reserved as an operator decision. Wave E
previewed the change read-only; nothing was applied.

## Evidence (2026-12-13)

Executed preview (master run, read-only):

```
$ node scripts/context-policy.mjs --preview
cliproxyapi/gpt-5.6-luna   reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-5.6-sol    reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-5.6-terra  reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-6-astra    reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-6-luna     reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-6-sol      reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-6.2-astra  reserveTokens: 16450 -> 128000 (drift)
cliproxyapi/gpt-6.3-astra  reserveTokens: 16384 -> 128000 (drift)
changes=8 unchanged=212 invalid=0
summary match=212 drift=8 invalid=0 unresolved=5 unknown=0 not-applicable=6
check PASS exit=0
```

All 8: catalog-exact contextWindow 272000 / maxTokens 128000
(`~/.pi/agent/cliproxyapi-models.json`); derived reserve 128000, derived
trigger 144000 vs effective ~255.6k today. 500K-window siblings already
match at reserve 224000; go/opencode-go alias variants match at 874000.

## Decision: defer all (Option C)

- Drift is not invalid (invalid=0, triggers positive); no unsafe state.
- Applying drops the core compaction trigger 255.6k -> 144k on enabled
  routes (gpt-6-luna, gpt-6-sol, gpt-5.6-luna): earlier compaction is a
  context-quality cost, an operator judgment call.
- Benefit is partly nullified upstream: cliproxyapi 1.5.1 proactive path
  resolves compaction settings without a model (router-for-me#62), so it
  stays at ~255616 regardless of overrides.
- Whether the gateway actually admits 128k generation on these routes is
  unverified (catalog claim only, no live probe by design).

Options recorded: A apply all 8 (operator runs --apply; whole-derivation,
no per-route flag exists); B apply the 3 enabled routes (needs hand-edit
or new subset flag).

## Revisit triggers

(a) Live evidence a route generates >16.4k output near the window edge;
(b) upstream cliproxyapi#62 ships (proactive path honors per-model
reserve); (c) operator explicitly accepts the 144k trigger.

## Consequences

Zero writes performed in Wave E. Drift stays documented here and on map
#199. `references/context-budget.md` sentence "provider publishes 16384"
for cliproxyapi/* is stale for these 8; refresh it when/if apply happens.
