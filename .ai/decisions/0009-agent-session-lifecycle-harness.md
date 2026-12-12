# 0009 - AgentSession lifecycle harness (CP-R05, #223)

Status: accepted, delivered on the CP-R05 worktree branch (not yet merged).

## Context

CP-R02 verified real components (trigger, SettingsManager, pi-vcc handler,
cliproxy controller) but left the full AgentSession loop NOT VERIFIED:
exactly-once compaction in a live session, resume/fork after compaction,
HA fallback during compaction, model switch mid-session, and disposal
order were unproven.

## Decision

- New harness `scripts/agent-session-runtime.test.mjs` (10 tests) over the
  ACTUAL installed Pi 1.10.0: real `AgentSessionRuntime` (resume/fork/
  dispose), real `SessionManager` JSONL in temp dirs, real
  `SettingsManager`, real extension loading via `DefaultResourceLoader`,
  and the official pi-ai `fauxProvider` registered via the public
  `ModelRuntime.registerNativeProvider` seam. Zero egress (faux stream
  functions are the only transport), zero production settings (temp
  agentDir/cwd/auth/models; credential seeded only into the temp store).
  Reuses CP-R04 `lib/runtime-discovery.mjs` (`gateRuntime`,
  `makeTrackedTemp`, `preserveEnv`) without forking resolution logic.
- Scenarios: exactly-once threshold compaction (tokensBefore 4592 > trigger
  4000, window 5000; no repeat next turn; regrowth recompacts), marker-tool
  execution order across compaction, resume with compaction pending
  (captured disabled at usage 4592 > 4000, compacted pre-turn on resume),
  resume+fork preserve the compacted projection with the parent file
  bytes unchanged by fork (byte-for-byte compare), model switch
  small-a->small-b recomputes the trigger with the
  per-model reserve (tokensBefore 3333 crosses 1300, not 4000), hook
  on/off differentials (real pi-vcc: 0 provider summary calls,
  `fromHook=true`, `details.compactor=pi-vcc`; core: 1 faux summary call),
  summary failure injection (throw -> `compaction_end` error, no entry,
  retry compacts exactly once), mid-compaction abort, disposal order.
- Two OBSERVED pins, not contracts: (1) an empty summary text is accepted
  silently (entry appended with `summary=""`, no error) — history replaced
  by an empty checkpoint; (2) `AgentSession.prompt()` on a disposed session
  still dispatches to the provider (the captured extension ctx throws the
  stale error on EACH probed surface — `sessionManager.getSessionId`,
  `getSystemPrompt`, `ui.notify` and `getContextUsage` all THREW stale
  after dispose on Pi 1.10.0, asserted per surface — listeners are
  cleared, but the run loop still executes).
- Real pi-high-availability is NOT VERIFIED: its entrypoint hardcodes
  `~/.pi/agent/ha.json`/`auth.json` (no redirect seam), so loading it would
  mutate production state; it is also not in the pinned CI runtime set.
  The HA row uses a labeled test double at the public
  `turn_end`/`model_select`/`pi.setModel` seams (quota error -> trigger ->
  `model_select` -> next provider call on the fallback model; hook-off:
  no switch). Seam finding: a bare native provider's auth snapshot stays
  unconfigured (`registerNativeProvider` marks provisionally only from
  provider config), so extension `pi.setModel()` returns false until
  refresh/credential — upstream seam request drafted on #223.

## Consequences

- The mandatory CI runtime job now also runs this harness
  (`PI_MODEL_FIT_REQUIRE_RUNTIME=1`); ordinary `npm test` skips cleanly
  without a Pi install (10 skipped, exit 0 verified).
- Live provider/WebSocket/Codex dispatch and real HA failover remain
  NOT VERIFIED rows on #223.
- NOT VERIFIED: HA fallback DURING compaction (not even double-covered).
- NOT VERIFIED: tool result pending across compaction cut (only
  tool-after-compaction/resume covered).
