# Multi-source model-fit comparison (2026-10-26)

## Scope and method

Read-only comparison for the canonical and HA failover matrices. Sources were collected through the local data-research stack (`firecrawl-local` at `127.0.0.1:3010/mcp`) plus local Pi inventory/preflight and official provider documentation. Social results are leads/anecdotes, not entitlement or quality proof.

## Runtime evidence

- Data stack: 10 containers running/healthy at inspection.
- Pi preflight: 70 listed models; 7 HA groups ready; all configured matrix routes were catalog-reachable.
- OpenAI plan detector: `plus`.
- Anthropic plan detector: `unknown`.
- CLIProxyAPI entitlement, inference, latency, quota and billing boundary: `UNKNOWN` / `NOT RUN`.
- No live route, credential, alias, or HA configuration was changed.

## Source comparison

| Evidence class | Result | Weight |
|---|---|---|
| Official provider docs | Sonnet 4.6 is positioned for broad coding/agent work; Opus 4.6 for deep reasoning, review and large codebases; GPT-6 Luna for efficient focused/tool-heavy work; Gemini 3.8 Flash for long-horizon engineering and agents. | Primary, but vendor-reported |
| Reddit via Firecrawl | Users commonly describe Luna as sustainable daily coding, Sol/Astra as more quota-expensive, Sonnet as practical, and Opus as stronger for difficult review/debugging. | Anecdotal; no controlled benchmark |
| X via Firecrawl | Workflow reports commonly keep GPT as primary and Opus as backup; other posts claim Opus variability or recommend GPT 5.4/Opus 4.5. | Anecdotal and contradictory |
| YouTube via Firecrawl | Comparisons cover GPT 5.4 vs Opus 4.6 and thinking/non-thinking, but indexed descriptions do not provide role-matched controlled measurements. | Uncontrolled/promotional |

## Matrix decision

**Decision: retain the current canonical matrix and failover order. No route mutation is justified by the available evidence.**

| Group | Current primary | Failover order | Assessment |
|---|---|---|---|
| `development` | `cliproxyapi/claude-sonnet-4-6:off` | `gpt-6-luna:high` -> `gpt-6-sol:medium` -> `gpt-6-astra:medium` | Coherent coding default; Luna is the best provisional fallback. |
| `reviewer` | `cliproxyapi/claude-opus-4-6-thinking:off` | `gpt-6-luna:high` -> `gemini-3.8-flash-high:high` | Opus remains the fit for deep review. If unavailable, use Luna first; all remain behind the same CLIProxyAPI gateway. |
| `research` | `cliproxyapi/gpt-5.6-luna:xhigh` | `gpt-6-luna:xhigh` -> `gemini-3.8-flash-high:high` | GPT-6 Luna is an A/B candidate, not an approved replacement without inference/quota evidence. |
| `testing` | `cliproxyapi/gpt-5.6-luna:high` | `gpt-6-luna:high` -> `gemini-3.8-flash-high:high` | Meets the output/context floor; retain pending workload tests. |
| `scout` | `cliproxyapi/gemini-3.8-flash-high:medium` | `gpt-6-luna:medium` | Large-context scouting fit; retain. |
| `summary` | `cliproxyapi/gemini-3.5-flash-lite:low` | `gemini-3.1-flash-lite:low` | Cost/speed-oriented same-family fallback; retain. |

Role mapping: developer/qa/release/sre -> `development`; reviewer/oracle/architect/security -> `reviewer`; researcher -> `research`; tests-expert -> `testing`; scout -> `scout`; summarizer -> `summary`.

## Route and context checks

All configured CLIProxyAPI routes pass local catalog shape checks and the 32K output minimum for developer/test/reviewer roles. Local gateway metadata reports 200K/64K for Claude routes, 272K/128K for GPT routes, and 1M/65.5K for Gemini routes. Public documentation reports different upstream limits; local gateway metadata remains authoritative for runtime shape.

## Verification

- `node scripts/preflight.mjs --json --refresh`: PASS.
- `node scripts/inventory.mjs`: PASS.
- `node scripts/plan.mjs`: PASS (`openai=plus`, `anthropic=unknown`).
- `node scripts/catalog.mjs --json`: PASS.
- `node scripts/benchmark.mjs --json`: route correctness PASS; inference/latency NOT RUN; quota UNKNOWN.
- `node --test scripts/report.test.mjs`: PASS 1/1.
- `node --test scripts/benchmark.test.mjs scripts/runtime-model-refresh.test.mjs`: PASS 3/3.
- `node scripts/report.mjs --out reports/2026-10-26.md`: PASS.

The report generator was corrected so role recommendations, GGA recommendation, and HA tables derive from current inventory/preflight routes rather than stale hardcoded model IDs.

## Sources

Official:

- https://www.anthropic.com/news/claude-sonnet-4-6
- https://www.anthropic.com/news/claude-opus-4-6
- https://openai.com/index/introducing-gpt-6-sol-and-luna/
- https://developers.openai.com/api/docs/models/gpt-6-luna
- https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash
- https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan
- https://support.anthropic.com/en/articles/11145838-using-claude-code-with-your-max-plan

Social/community results collected through local Firecrawl:

- https://www.reddit.com/r/codex/comments/1w7jtu6/astra_vs_sol_usage/
- https://www.reddit.com/r/codex/comments/1wecmq0/how_many_of_you_guys_have_switched_back_to_sol/
- https://www.reddit.com/r/ClaudeAI/comments/1sivjtv/claude_sonnet_46_vs_claude_opus_46_which_is/
- https://www.reddit.com/r/ClaudeAI/comments/1rcjb4v/is_opus_46_worth_the_extra_token_usage_vs_sonnet/
- https://x.com/CrypSaf/status/2040817744342294865
- https://x.com/claudeai/status/2019467372609040752
- https://x.com/ziwenxu_/status/2043379914892575076
- https://www.youtube.com/watch?v=NSez63Ngmxo
- https://www.youtube.com/watch?v=q9hI-MtKu2Q
- https://www.youtube.com/watch?v=-0xKV2i6M4U
