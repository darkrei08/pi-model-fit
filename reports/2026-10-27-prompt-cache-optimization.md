# Prompt Cache Optimization Audit (2026-10-27)

## Scope and evidence boundary

Task 3 audited Pi 1.4.0, Pi Herdr/Workflow session boundaries, CLIProxyAPI, provider adapters, compaction, and cache telemetry. No credentials, auth files, installed packages, unrelated worktrees, or provider configuration were changed. No paid inference or artificial keep-alive request was sent.

Research used the Task 2 `reusable-data-search` helper. Retrieval time was 2026-10-27 UTC; helper records reported fresh sources unless noted.

## Baseline

| Check | Result |
|---|---|
| Worktree | clean before task-document creation |
| Existing Node tests | 3/3 PASS |
| Static route benchmark | 15 routes; correctness PASS |
| Context safety | UNKNOWN for incomplete route metadata |
| Inference, latency, efficiency | NOT RUN; no inference workload authorized |
| Quota and cost boundary | UNKNOWN |
| Provider cache hit/miss telemetry | NOT RUN in the baseline benchmark |
| Existing local CPA evidence | `reports/2026-10-22-cliproxy-live.json` contains provider usage and cached-token fields, but is historical and not a controlled before/after run |

## Verified local runtime facts

- Pi 1.4.0 persists assistant usage, cache-warming usage entries, model changes, system prompt/tool patches, compaction entries, and context edits in JSONL sessions.
- Pi exposes `promptCache.short`/`promptCache.long` model metadata, a cache warmer that refreshes at 90% of provider TTL when economics justify it, and cache statistics that identify likely misses without claiming provider-side proof.
- OpenAI Responses uses `sessionId` as the prompt-cache identity in the installed adapter and limits the key to 64 Unicode characters. OpenAI Codex and CLIProxyAPI close reused Codex WebSockets after compaction so stale server-side context cannot retrigger compaction.
- Workflow sessions and runs are separated by exact project cwd, session ID, and run ID. Herdr transports cwd and session identity; no shared prompt/cache state was observed.
- The installed CLIProxyAPI model cache contains context, output, cost, compatibility, and freshness metadata, but no verified prompt-cache TTL field. The provider package documents cache-preserving mid-session reasoning changes for supported models and usage fields `cacheRead`/`cacheWrite`.

## Bounded official-source research

| Source | Claim status | Relevant claim |
|---|---|---|
| https://pi.dev/docs/latest/compaction | VERIFIED | Compaction summarizes old context; Pi documents that one-off summarization requests disable prompt-cache writes. |
| https://pi.dev/docs/latest/sessions | VERIFIED | The active session branch is combined with system prompt, tools, skills, extensions, and context files; sessions are not provider cache storage. |
| https://vekexasia.github.io/pi-extensible-workflows/developers.html | VERIFIED | Workflow/subagent SDK sessions preserve provider loading and recovery; settings and project/run/session boundaries are explicit. |
| https://developers.openai.com/api/docs/guides/prompt-caching | VERIFIED | Common static content should be placed at the beginning; cached-token usage is observable; cache keys/retention are request-level controls. |
| https://ai.google.dev/gemini-api/docs/caching | VERIFIED | Gemini implicit caching favors large common prefixes sent close together; cached tokens are exposed in usage. |
| https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md | VERIFIED for API scope, UNAVAILABLE for cache semantics | The User API documents model catalog/auth endpoints, but not prompt-cache behavior. It cannot establish cache reuse for this local gateway. |
| https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching | UNAVAILABLE | The helper's HTTP route exceeded its response limit; Crawl4AI was not configured and Playwright fallback was disabled. No Anthropic cache claim is made from this source. |

## Implemented narrow improvement

Added `scripts/cache-audit.mjs`, a credentials-free, single-session observer. It hashes the effective persisted system sections, tool declarations, cwd, route, and thinking level without emitting prompt contents. It reports:

- provider-reported `cacheRead`/`cacheWrite` tokens and cached-input share;
- requests with a reported cache read versus zero reported cache reads;
- structural invalidation boundaries for model changes, reasoning changes, tool/system patches, compaction, context edits, custom messages, and branch summaries;
- per-request prefix fingerprint changes, with `isolation.sharedState=false` and no cross-session cache state.

This is intentionally diagnostic, not a cache-key rewrite. It turns existing Pi session telemetry into reproducible evidence for future prompt-prefix tuning without changing prompts, tools, provider traffic, or worktree isolation.

Usage:

```sh
node scripts/cache-audit.mjs --session ~/.pi/agent/sessions/--project--/<session>.jsonl --json
```

A reported zero `cacheRead` is not asserted to be a provider cache miss; it is labeled `reportedZeroReadRequests` because adapters and gateways can omit cache usage.

## Verification

- `node --test scripts/*.test.mjs extensions/*.test.mjs`: 7/7 PASS.
- `node --check scripts/cache-audit.mjs`: PASS.
- `node scripts/cache-audit.mjs --session tests/fixtures/prompt-cache-session.jsonl --json`: PASS; observed `cacheRead=80`, `cacheWrite=100`, cached-input share `0.4`, one reported cache-read request, and tool/model/compaction invalidation boundaries.
- `node scripts/benchmark.mjs --json`: 15 routes; correctness PASS; context safety UNKNOWN; efficiency, latency, and inference NOT RUN; consumption/quota UNKNOWN. The change does not alter route selection or static benchmark output.
- `git diff --check`: PASS.

Provider-side before/after latency, billing, and live cache hit/miss counts remain NOT RUN. The fixture numbers above are deterministic parser evidence, not provider measurements.

## Recommendations left unimplemented

- Do not share prompt-cache keys across sessions, subagents, or worktrees without identical route, system prompt, tools, cwd/resource context, and provider telemetry.
- Do not add `promptCache` TTL metadata to CLIProxyAPI models until the gateway documents and exposes the exact retention behavior.
- Do not add keep-alive traffic beyond Pi's existing economics-gated cache warmer.
- A live before/after provider benchmark remains NOT RUN and requires explicit free/authorized inference plus provider usage and latency evidence.
