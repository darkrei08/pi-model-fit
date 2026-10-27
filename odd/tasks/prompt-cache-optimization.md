# Prompt Cache Optimization
Task 3 for `pi-model-fit`; branch `feat/prompt-cache-optimization`.
Read this document through `## Log` before implementation. Keep edits within the assigned surfaces.

## Specs

### S1
> Audit and optimize Pi prompt caching across Pi.dev, Pi Herdr Orchestration, Pi Extensible Workflows, model routing, CLIProxyAPI, installed compaction extensions including pi-cached-compaction, and session/subagent/worktree continuity. Investigate provider-specific cache behavior, reuse, invalidation, TTL, stable prompt prefixes, context injection, subagent spawning, and cache misses. Implement only verified optimizations that maximize reusable prompt prefixes across compatible sessions, avoid unnecessary system-prompt/tool-schema changes, reduce redundant context injection/cache misses, preserve agent/worktree isolation, respect provider/proxy limitations, and measure cache hits/misses, cached tokens, latency, and cost where supported. Never introduce artificial keep-alive requests or paid calls without measured benefit and explicit budget authorization. Never claim cache reuse without telemetry or reproducible evidence.

### S2
> READ / RESEARCH FIRST
> 1. Read AGENTS.md, README.md, existing odd task docs, context-budget references, scripts, reports, and current tests through the relevant sections.
> 2. Inspect the actual installed Pi 1.4.0 provider adapters, session serialization, compaction packages, PiWorkflow runtime/Herdr transport sources, and local CLIProxyAPI configuration shape without printing secrets/auth files.
> 3. Use the new Data Search skill for bounded official-source research, including Pi.dev, Pi Extensible Workflows, Herdr, provider cache documentation, and CLIProxyAPI docs. Record URLs, access dates/freshness, and whether each claim is verified, inferred, or unavailable.
> 4. Establish a before baseline using deterministic local fixtures or provider telemetry already available. If live provider cache headers/usage are unavailable, mark those dimensions NOT RUN/UNVERIFIED and do not fabricate numbers.
> 5. Derive one or more narrow candidate optimizations only after the baseline shows a measurable or reproducible cause.

### S3
> ALLOWED EDIT SURFACES
> - scripts/**
> - extensions/**
> - references/**
> - reports/**
> - tests/**
> - odd/tasks/**
> - odd/prompt-cache-optimization/**
> - README.md
> Do not modify installed software, provider credentials, auth files, unrelated repositories, or broad role mappings outside this worktree.

### S4
> IMPLEMENTATION / VERIFICATION
> - Create/reconcile odd/tasks/prompt-cache-optimization.md before the first source write and mirror durable decisions to Engram if available.
> - Prefer the smallest compatible change. Preserve isolation: no shared mutable prompt/cache state across unrelated agents or worktrees.
> - Add tests or assert-based checks for every non-trivial changed behavior, including stable-prefix construction, invalidation boundaries, context deduplication, and telemetry parsing if applicable.
> - Run focused tests, repository checks, and a deterministic before/after benchmark. Use real provider/network tests only when already authorized and free; otherwise document NOT RUN. Validate any runtime path with actual Pi/Herdr/workflow boundaries where practical.
> - Update docs/help for changed behavior. Inspect diff/status and make one focused local Conventional Commit only after successful validation. Do not push, merge, open a PR, or delete unverified resources.
> - Report exact cache evidence: hit/miss telemetry, cached token counts, latency, cost, or explicit unavailable/NOT RUN. Separate implemented verified improvements from recommendations that remain unproven.

### S5
> REPORTING
> ORCH_RUN=mission-nested-herdr-data-search-cache-20261027, ORCH_AGENT=task3_prompt_cache, ORCH_MASTER=master_chief.
> Report with orch_report at each lifecycle phase and at least every 10 minutes; use orch_ask for blockers. Final action must be READY, DEVELOPMENT, BLOCKED, or FAILED with branch, worktree, commit, changed files, exact checks and benchmark results, memory state, risks, and next action. Do not close the pane; the master decides after reconciliation.

## Tasks
- T1 (S1-S2): Establish baseline and inspect installed/local runtime sources. Route: worker. Commit: 7b9dde7.
- T2 (S2): Perform bounded official-source research through reusable-data-search. Route: worker. Commit: 7b9dde7.
- T3 (S1,S3-S4): Implement one verified narrow optimization with tests/docs. Route: worker. Commit: 7b9dde7.
- T4 (S4-S5): Verify, benchmark, inspect, commit, and report. Route: worker. Commit: 7b9dde7.

## Log

### L1
> You are the dedicated Pi worker for TASK 3, opened only after Task 2 was validated.
>
> REPOSITORY / WORKTREE
> - Repository: /root/git/personale/pi-model-fit
> - Worktree: /root/.herdr/worktrees/pi-model-fit/prompt-cache-optimization
> - Branch: feat/prompt-cache-optimization
> - Herdr workspace/pane: w2M:p1, agent: task3_prompt_cache
> - Do not edit any other worktree or repository.
>
> DEPENDENCY HANDOFF
> Task 2 delivered and committed reusable Data Search skill at commit 346faba in /root/.herdr/worktrees/data-research-stack/reusable-data-search. Use its documented interface for research, without copying its implementation:
> - Skill: /root/.herdr/worktrees/data-research-stack/reusable-data-search/skills/reusable-data-search/SKILL.md
> - Helper: node /root/.herdr/worktrees/data-research-stack/reusable-data-search/skills/reusable-data-search/bin/search.mjs --url <URL> --json
> Read the skill before researching. Its smoke limitations are known: Crawl4AI token absent and Scrape_01 worktree data directory absent. Do not invent endpoints or expose credentials.
>
> OBJECTIVE
> Audit and optimize Pi prompt caching across Pi.dev, Pi Herdr Orchestration, Pi Extensible Workflows, model routing, CLIProxyAPI, installed compaction extensions including pi-cached-compaction, and session/subagent/worktree continuity. Investigate provider-specific cache behavior, reuse, invalidation, TTL, stable prompt prefixes, context injection, subagent spawning, and cache misses. Implement only verified optimizations that maximize reusable prompt prefixes across compatible sessions, avoid unnecessary system-prompt/tool-schema changes, reduce redundant context injection/cache misses, preserve agent/worktree isolation, respect provider/proxy limitations, and measure cache hits/misses, cached tokens, latency, and cost where supported. Never introduce artificial keep-alive requests or paid calls without measured benefit and explicit budget authorization. Never claim cache reuse without telemetry or reproducible evidence.
>
> READ / RESEARCH FIRST
> 1. Read AGENTS.md, README.md, existing odd task docs, context-budget references, scripts, reports, and current tests through the relevant sections.
> 2. Inspect the actual installed Pi 1.4.0 provider adapters, session serialization, compaction packages, PiWorkflow runtime/Herdr transport sources, and local CLIProxyAPI configuration shape without printing secrets/auth files.
> 3. Use the new Data Search skill for bounded official-source research, including Pi.dev, Pi Extensible Workflows, Herdr, provider cache documentation, and CLIProxyAPI docs. Record URLs, access dates/freshness, and whether each claim is verified, inferred, or unavailable.
> 4. Establish a before baseline using deterministic local fixtures or provider telemetry already available. If live provider cache headers/usage are unavailable, mark those dimensions NOT RUN/UNVERIFIED and do not fabricate numbers.
> 5. Derive one or more narrow candidate optimizations only after the baseline shows a measurable or reproducible cause.
>
> ALLOWED EDIT SURFACES
> - scripts/**
> - extensions/**
> - references/**
> - reports/**
> - tests/**
> - odd/tasks/**
> - odd/prompt-cache-optimization/**
> - README.md
> Do not modify installed software, provider credentials, auth files, unrelated repositories, or broad role mappings outside this worktree.
>
> IMPLEMENTATION / VERIFICATION
> - Create/reconcile odd/tasks/prompt-cache-optimization.md before the first source write and mirror durable decisions to Engram if available.
> - Prefer the smallest compatible change. Preserve isolation: no shared mutable prompt/cache state across unrelated agents or worktrees.
> - Add tests or assert-based checks for every non-trivial changed behavior, including stable-prefix construction, invalidation boundaries, context deduplication, and telemetry parsing if applicable.
> - Run focused tests, repository checks, and a deterministic before/after benchmark. Use real provider/network tests only when already authorized and free; otherwise document NOT RUN. Validate any runtime path with actual Pi/Herdr/workflow boundaries where practical.
> - Update docs/help for changed behavior. Inspect diff/status and make one focused local Conventional Commit only after successful validation. Do not push, merge, open a PR, or delete unverified resources.
> - Report exact cache evidence: hit/miss telemetry, cached token counts, latency, cost, or explicit unavailable/NOT RUN. Separate implemented verified improvements from recommendations that remain unproven.
>
> REPORTING
> ORCH_RUN=mission-nested-herdr-data-search-cache-20261027, ORCH_AGENT=task3_prompt_cache, ORCH_MASTER=master_chief.
> Report with orch_report at each lifecycle phase and at least every 10 minutes; use orch_ask for blockers. Final action must be READY, DEVELOPMENT, BLOCKED, or FAILED with branch, worktree, commit, changed files, exact checks and benchmark results, memory state, risks, and next action. Do not close the pane; the master decides after reconciliation.

### L2
2026-10-27: Baseline and source mapping completed. Pi 1.4.0 already provides provider-specific cache telemetry, cache warming, cache-stats invalidation detection, and session-scoped cache identity. Official research fetched through the Task 2 reusable-data-search helper: Pi compaction/sessions, pi-extensible-workflows developers, OpenAI prompt caching, Gemini context caching, and CLIProxyAPI User API. Anthropic prompt-caching fetch was unavailable because the HTTP response exceeded the helper limit and Crawl4AI/Playwright fallbacks were unavailable. No live provider inference was authorized.

2026-10-27: Implemented the narrow credentials-free observer in `scripts/cache-audit.mjs`. It fingerprints persisted system sections, tools, cwd, route, and thinking level per session; reports cacheRead/cacheWrite usage, cached-input share, and structural invalidation boundaries without emitting prompt text or sharing state across sessions. Added `scripts/cache-audit.test.mjs`, `tests/fixtures/prompt-cache-session.jsonl`, README usage, and `reports/2026-10-27-prompt-cache-optimization.md`. Final verification: 7/7 Node tests PASS, syntax PASS, fixture telemetry observed 80 cacheRead / 100 cacheWrite with 0.4 cached-input share, static benchmark 15 routes with correctness PASS; inference/latency/efficiency NOT RUN and quota UNKNOWN. Commit: 7b9dde7.
