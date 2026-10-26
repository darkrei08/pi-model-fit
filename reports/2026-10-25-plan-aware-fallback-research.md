# Plan-aware fallback and research-toolchain update (2026-10-25)

## Decision

Retain the canonical matrix and failover order. If `cliproxyapi/claude-opus-4-6-thinking` is unavailable, the provisional non-Opus fallback for reviewer-family roles is `cliproxyapi/gpt-6-luna:high`. It is already in the reviewer failover chain and changes the model family, but it does **not** remove the shared CLIProxyAPI gateway failure domain.

No automatic native-provider substitution is approved: native OpenAI listing and local plan detection do not prove the intended account, quota, or gateway billing boundary.

## Local evidence

- OpenAI plan detector: `plus`.
- Anthropic plan detector: `unknown`.
- Pi catalog: 70 listed models; current gateway routes are Pi-listed/reachable by catalog visibility.
- CLIProxyAPI entitlement, inference, latency and quota: `UNKNOWN` / `NOT RUN`.
- Current active routes remain:
  - Opus roles: `cliproxyapi/claude-opus-4-6-thinking:off`.
  - General implementation: `cliproxyapi/claude-sonnet-4-6:off`.
  - Research: `cliproxyapi/gpt-5.6-luna:xhigh`.
  - Tests: `cliproxyapi/gpt-5.6-luna:high`.
  - Scout: `cliproxyapi/gemini-3.8-flash-high:medium`.
  - Summary: `cliproxyapi/gemini-3.5-flash-lite:low`.

## Plan and usage evidence

Official OpenAI documentation says Plus/Pro usage depends on model, task, context, reasoning, tools and speed; it does not establish this gateway's quota. Official Anthropic documentation says Pro/Max usage is shared across Claude and Claude Code and that model choice/context/tool use affects limits. Public plan text is not account or CLIProxyAPI entitlement proof.

Community Reddit/X/YouTube findings remain anecdotal:

- Users report Opus can consume Claude plan capacity faster than Sonnet.
- Users report Luna generally stretches Codex allowance better than Sol/Astra, with task-dependent quality.
- Some users report inconsistent adaptive-thinking behavior; these reports do not prove hidden fallback or model substitution.
- Indexed YouTube comparisons were promotional/uncontrolled and did not provide a role-matched benchmark.
- X results were sparse and mostly user workflow reports, not authoritative measurements.

## Reusable research hierarchy

`HTTP/fetch -> Crawl4AI or Firecrawl -> Lightpanda or authorized BrowserOS -> Chromium + Playwright/Puppeteer`.

Use Judgment-Day-style independent verifier/skeptic passes, deduplicate repeated claims, and report source type, date, task setup, limitations, plan boundary and confidence. See `references/research-toolchain.md`.

## Matrix refresh verification

The post-documentation runtime refresh exited `0`; all seven live HA groups were unchanged and no lock remained. The canonical and failover matrices were retained without a route mutation.

## Sources

- https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan
- https://help.openai.com/en/articles/20001516-managing-usage-with-gpt-6-astra-in-work-and-codex
- https://support.anthropic.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan
- https://www.reddit.com/r/ClaudeAI/comments/1r8dou6/sonnet_46_saved_my_max_5x_plan/
- https://www.reddit.com/r/codex/comments/1w8t735/how_are_you_using_gpt6_astra_in_codex_and_is_the/
- https://www.reddit.com/r/codex/comments/1wptlvk/gpt6_luna_in_codex_does_zero_reasoning_high/
- https://x.com/td2sk/status/2085566341893988433
- https://www.youtube.com/watch?v=1fNnJ24sntI
- https://www.youtube.com/watch?v=xErGOM3N4TI
- https://github.com/unclecode/crawl4ai
- https://github.com/lightpanda-io/browser
- https://github.com/browseros-ai/BrowserOS
- https://github.com/firecrawl/firecrawl
