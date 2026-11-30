# Provider diversification and supported-context directive (2026-10-26)

Scope: add reusable pi-model-fit guidance for research-tool selection, quota-aware provider diversification, and supported-only 300K context targets.

## Specs

1. **S1**: "Aggoungila come dorettovq d distrivu nelle sorettve agebtivhe della skilla pi modl fit E a csa servn firecwlaer crawlerai lightpanda ecceera ? Se poi ho tanti abbonament diversi openai gemino ecctera devi diverifocare per nn concludere subito le 5 ore o il.likote diversifica ed aggiorna la ntrice"
2. **S2**: "CLIProxy primary + native fallback"
3. **S3**: "Aumenra il cohtesto a 300k token per adattare meglio gli svilippo a lungo termine ed aggoena tutto anche localmebte e sui kiei repo cross repo"
4. **S4**: Use 300K only when the exact local route catalog proves at least 300K; never overwrite a 272K or smaller runtime limit.

## Tasks

- T1 (S1-S4): Add reusable research-tool and provider-diversification directives to the canonical and repository pi-model-fit skill copies. Route: documentation. Status: done in this repository at `43b26c1` (`references/research-toolchain.md` plus the `SKILL.md` research directive) and `33bdfca`, both ancestors of `origin/main`; the installed canonical copy under `/root/.agents/skills/` is an external path and stays out of scope until explicitly authorized.
- T2 (S1-S2): Add native-provider fallback routes behind the current CLIProxyAPI primaries using only Pi-listed routes. Route: dotenv canonical matrix. Status: BLOCKED, other domain. Belongs to dotenv, not this repository: routing configuration is the store domain's, and at dotenv `141b06e` `pi/agent/models.json` registers only `openrouter` (zero models) and `openai-codex`, with every `ha-failover.example.json` group listing only `cliproxyapi/*` and `opencode-go/*` entries.
- T3 (S3-S4): Record supported-only context policy in Pi/model-fit and dotenv documentation without changing unsupported runtime metadata. Route: documentation and token-budget checks. Status: out of scope, runtime-owned. `references/context-budget.md` already records the gateway catalog as the authoritative limit and reports the registered 272,000 instead of a 300K claim; raising a runtime context limit or triggering a compaction is the Pi runtime's work, not this repository's.
- T4 (S1-S4): Verify cross-repo configuration, route reachability, and effort/context safety. Route: focused checks. Status: out of scope, runtime-owned. The verification depends on the T2 route change and the T3 runtime limit, so it cannot be run from here; this repository neither probes another repository's routes nor reads runtime compaction state.

All four rows are resolved by `.ai/decisions/0004-provider-context-policy-scope.md`, which assigns T2 to dotenv and T3/T4 to the Pi runtime.

## Log

L1: "Aggoungila come dorettovq d distrivu nelle sorettve agebtivhe della skilla pi modl fit E a csa servn firecwlaer crawlerai lightpanda ecceera ? Se poi ho tanti abbonament diversi openai gemino ecctera devi diverifocare per nn concludere subito le 5 ore o il.likote diversifica ed aggiorna la ntrice"
L2: "Aumenra il cohtesto a 300k token per adattare meglio gli svilippo a lungo termine ed aggoena tutto anche localmebte e sui kiei repo cross repo"

2026-10-26: Audit found one Codex account, eight active Antigravity accounts in CLIProxyAPI, and Pi-configured native Anthropic/OpenAI/OpenCode providers; Google native catalog is unavailable. The user selected gateway-primary/native-fallback and supported-only 300K context handling. Current GPT gateway routes are 272K and must not be relabeled 300K.

2026-10-26 verification: Both canonical and repository skill copies contain the new provider-diversification and supported-only context directive. Pi-model-fit report test: PASS. `git diff --check`: PASS. No commit or push was performed.

2026-10-26 decision: For each full model-fit report, use every relevant service in the Docker Compose research stack and record used services plus available services excluded with reasons. Do not force BrowserOS, Lightpanda, or Chromium/Playwright when the source and verification task do not require them. Repository skill updated; the installed canonical copy remains unsynchronized pending explicit authorization for the external path.

2026-10-26 configuration: Installed official Pi skills from `firecrawl/cli` (`firecrawl-agent`), `browseros-ai/BrowserOS` (`browseros-neo`), and `lightpanda-io/agent-skill` (`lightpanda`) under `/root/.agents/skills/`. Added `browseros-neo` at `http://127.0.0.1:9010/mcp` to `/root/.pi/agent/mcp.json`; Pi reports Firecrawl (26 tools) and BrowserOS (21 tools) connected. Lightpanda CDP at `127.0.0.1:9222` and Playwright/Chromium HTTP at `127.0.0.1:3000` are reachable through the stack. No official Crawl4AI or Playwright skills were found; no community substitutes were installed. Compose config and stack smoke remain PASS (9/9).
