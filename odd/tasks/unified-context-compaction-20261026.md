# Unified context compaction, prompt cache optimization, and token budgeting (2026-10-26)

Cross-repository mirror of `dotenv/odd/tasks/unified-context-compaction-20261026.md`.

## Specs

- S1: Audit actual Pi/dotenv registration for native/custom compaction, prompt cache, pruning, truncation, memory, Engram, workflow checkpoints, subagent transfer, and token budgeting. Never expose or commit secrets.
- S2: Inspect `https://github.com/nicobailon/pi-cached-compaction` and verify proxy/cache assumptions rather than trusting upstream claims.
- S3: Compare and benchmark native and installed mechanisms, separating measured results from estimates.
- S4: Establish one compaction authority; keep Engram, checkpoints, context transfer, tool truncation, and cache management complementary.
- S5: Preserve current canonical model IDs and native-provider entries. Simplify duplicate workflow aliases only after proving their consumers.
- S6: Integrate the result into the unified Pi.dev architecture with tests, documentation, rollback, and cross-repo verification.

## Tasks

- T1: Inventory role/model aliases, runtime registration, compaction, cache, memory, and workflow ownership.
- T2: Research pi-cached-compaction and CLIProxyAPI cache behavior.
- T3: Compare and benchmark mechanisms.
- T4: Propose role/alias simplification without model substitution.
- T5: Implement only evidence-backed changes and verify them.

## Log

L1: "Procedi ma attenzione che leggo native gemini eccetera in model poi esegui in altra sessioni pi agnet questo task ADDITIONAL MISSION: Unified Context Compaction, Prompt Cache Optimization and Token Budgeting"
L2: "Ecco non ha senso tutti questi alis dei ruoli Model aliases (19)"
L3: Decision: pi-vcc remains the sole compaction owner; native reserveTokens/keepRecentTokens remain trigger and cut controls; no proxy-side compactor is added. Disable only the unreferenced workflow-model-router selector, preserving starter role aliases, pi-ext-roles static aliases, native-provider entries, and canonical model IDs; leave the dormant router source untouched.
L4: Verification: a fresh `pi --list-models 'workflow/*'` reports no workflow virtual models; `cliproxyapi/gpt-5.6-luna` remains listed at 272K context and 128K max output; `pi-role --list` still exposes all 12 roles; jq checks, dotenv `check-config.sh`, and both repository diff checks pass. Reload/resume/failover inference was not run because no active session was restarted and no provider inference call was authorized.
L5: Delivery: the only live runtime change is removal of the reversible selector line `**/workflow-model-router.ts` from `/root/.pi/agent/pi/agent/pi-extensible-workflows/settings.json`; rollback is restoring that line. No commit, push, PR, or provider inference was performed. The current host's in-process catalog remains a stale pre-change observation and requires a new Pi process to refresh.
L6: Follow-up verification: a fresh Pi process passed the reload check with no `workflow/*` models, all 12 roles, and `cliproxyapi/gpt-5.6-luna` at 272K/128K. Isolated runtime refresh/session-start and synthetic HA fallback passed; the first unavailable route fell through to the second and persisted it. Provider inference was attempted but unavailable: CLIProxyAPI reported the ChatGPT usage limit and direct Anthropic OAuth returned `invalid_grant`. No successful inference result, live HA mutation, commit, push, or PR.
