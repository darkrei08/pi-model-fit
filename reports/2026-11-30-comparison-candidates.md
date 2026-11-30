# Canonical matrix candidate research — 2026-11-30

Status: PROPOSAL ONLY. `references/comparison-canon.md` is unchanged because the repository requires 24 canonical cells per route and four evidence gates; the new candidates below do not yet have complete task-matched values, entitlement proof, inference proof or quota proof.

Access date: 2026-11-30 UTC.

## Local provider and subscription inventory

| Source | Verified value |
|---|---|
| `node scripts/inventory.mjs` | logged-in providers: `opencode-go`, `google-antigravity`; 63 Pi-listed models; 21 roles. |
| `node scripts/plan.mjs` | `openai: plus`; `anthropic: unknown`. |
| `node scripts/quota.mjs --json` | 4 billing domains; same plan detection. |
| `/root/.pi/agent/pi-ext-roles/settings.json` | active aliases resolve only to `opencode-go/deepseek-v4.1-flash`, `opencode-go/deepseek-v4-pro`, `cliproxyapi/go/deepseek-v4.1-flash`, `cliproxyapi/gemini-4-hydrogen-xhigh`. |
| `node scripts/catalog.mjs --json` | 83 rows; `NEW`: `opencode-go/hungerg-free`, `opencode-go/longcat-2.5`. |

Catalog presence is not entitlement, inference or quota evidence.

## Candidates worth evaluating

| Candidate route | Provider | Subscription type | Local availability | Why it is useful | Official source |
|---|---|---|---|---|---|
| `opencode-go/glm-5.3` | OpenCode Go | Go $10/mo, Go Plus $40/mo, Go Teams $20/member/mo | Pi-listed; subscription tier and remaining allowance UNKNOWN | Strong reasoning/coding candidate on an independent upstream family; official Go docs list 0-day retention and a dedicated monthly allowance. | https://opencode.ai/docs/console/go/ |
| `opencode-go/glm-5.3-flash` | OpenCode Go | Go / Go Plus / Go Teams | Pi-listed; remaining allowance UNKNOWN | Low-cost flash candidate for high-volume work with 0-day retention; distinct from DeepSeek Flash. | https://opencode.ai/docs/console/go/ |
| `opencode-go/claude-haiku-5-5` | OpenCode Go via Anthropic | Go / Go Plus / Go Teams, or Claude Pro/Max/Ultra separately | Pi-listed; entitlement UNKNOWN | Long-context flash/summarizer candidate: official Claude docs list 1M context and 128K output; 30-day retention in Go docs. | https://platform.claude.com/docs/en/about-claude/models/overview ; https://opencode.ai/docs/console/go/ |
| `opencode-go/gpt-6-luna` | OpenCode Go via OpenAI | Go / Go Plus / Go Teams, or ChatGPT Free/Go/Plus for Codex | Pi-listed; entitlement UNKNOWN | Efficient high-volume coding/summarization candidate with an official subscription path and lower cost than Sol. | https://learn.chatgpt.com/docs/pricing ; https://opencode.ai/docs/console/go/ |
| `cliproxyapi/go/deepseek-v4.1-flash` | CLIProxyAPI upstream OpenCode Go | Upstream Go; gateway billing UNVERIFIED | Pi-listed and currently assigned | Keep under review: local gateway max output 16.4K is below the 32K recommendation for several assigned roles; do not promote until gateway data and role fit are verified. | https://api-docs.deepseek.com/quick_start/pricing |
| `cliproxyapi/gpt-6.2-sol` | CLIProxyAPI via OpenAI | API usage-based; also Codex on ChatGPT paid plans | Pi-listed; entitlement UNKNOWN | Official OpenAI docs call it the everyday coding/work model; 500K default Codex context and a Plus allowance are documented. | https://learn.chatgpt.com/docs/models ; https://learn.chatgpt.com/docs/pricing |
| `cliproxyapi/gpt-6.1-sol` | CLIProxyAPI via OpenAI | API usage-based; Codex Plus/Pro/Business/Edu replacement for GPT-5.5 | Pi-listed; entitlement UNKNOWN | Existing catalog route with documented Plus allowance; keep as a candidate but preserve the recorded 6.1-vs-6.2 quality dispute. | https://learn.chatgpt.com/docs/models ; https://learn.chatgpt.com/docs/pricing |
| `cliproxyapi/gemini-4-hydrogen-xhigh` | Google Antigravity via CLIProxyAPI | Google AI Free/Plus/Pro/Ultra/Enterprise | Pi-listed and currently assigned; local plan UNKNOWN | Only Gemini 4 model available on every Antigravity plan; keep as the control-route candidate while `gemini-3.8-flash` is retired on 2026-11-30. | https://antigravity.google/docs/models ; https://antigravity.google/docs/plans |
| `cliproxyapi/gemini-4-neon-xhigh` | Google Antigravity via CLIProxyAPI | Paid Google AI Pro/Ultra or Enterprise only | NOT locally listed; plan UNKNOWN | Frontier planning model with 512K context and xhigh effort, but neither Pi-listed locally nor proven by the local Google plan. Do not add now. | https://antigravity.google/docs/models |
| `glm-5.4` | Z.ai GLM Coding Plan | Lite $18, Pro $80, Max $168 per month | NOT locally listed; no local subscription evidence | Official flagship with 1M context/128K output and 1.5x GLM-5.3 quota, but plan-only and API access pending security assessment. Hold as future candidate. | https://z.ai/blog/glm-5.4 ; https://docs.z.ai/devpack/overview |

## Exclusions

| Model or family | Reason |
|---|---|
| `gemini-3.8-flash`, `gemini-3.1-pro`, `gemini-3-flash`, `claude-4.6`, `gpt-oss-120b` | Official Antigravity docs mark removal on 2026-11-30; OpenCode marks several as deprecated. |
| `hungerg-free`, other limited-time free routes | No stable published allowance; official docs say “free for a limited time” and some have training/retention exceptions. |
| `longcat-2.5` | `NEW` in catalog, but no verifiable vendor pricing page was found in the source registry; no role need currently proven. |
| `glm-5.4` as an active route | Plan-only; not Pi-listed locally and the standard Z.ai Model API is not yet documented as available. |
| image, embedding and decision models | Not chat/coding routes for the 21 workflow roles. |
| `claude-opus-5-5` as an active route | Official docs verify the model, but it is not Pi-listed locally and Anthropic plan/entitlement is unknown. |

## Data/research stack status

Research routing remains: HTTP fetch -> crawler (Crawl4AI/Scrape01/Firecrawl) -> Agent Reach fallback -> Lightpanda -> BrowserOS/logged-in browser -> full Chromium/Playwright. `references/research-toolchain.md` is the routing contract. No dependency or service was installed for this research.

- `node scripts/doctor.mjs --json --no-network`: PASS; configuration-only verdict, probes skipped.
- `web_search`: PASS for official-domain discovery.
- `rich_fetch`: PASS for Google Antigravity, OpenCode, ChatGPT Learn and DeepSeek official pages.
- Exa: BLOCKED; no `EXA_API_KEY` or `exaApiKey` in active config or environment. A key must be supplied through the operator's secret store before the Exa path can be verified.
- `reusable-data-search`: PASS for 9 of 10 official URLs through the configured HTTP helper; 1 failure escalated to Firecrawl and recovered. No dependency or service was installed.

### Reusable Data Search evidence

Provider: `http`; retrieval date 2026-11-30 UTC. Every successful record reports `freshness.status = fresh`, `freshness.ageDays = 0` and `omitted = 0`. Text was bounded by the helper default to 12,000 characters.

| Citation URL | Title | sourceType | retrievedAt | truncated |
|---|---|---|---|---|
| https://opencode.ai/docs/console/go/ | Go \| OpenCode | web | 2026-11-30T01:32:11.005Z | yes |
| https://opencode.ai/docs/console/models | Console models \| OpenCode | web | 2026-11-30T01:32:11.306Z | yes |
| https://antigravity.google/docs/models | Choose a model \| Google Antigravity Docs | web | 2026-11-30T01:32:11.662Z | yes |
| https://antigravity.google/docs/plans | Plans \| Google Antigravity Docs | web | 2026-11-30T01:32:12.151Z | no |
| https://learn.chatgpt.com/docs/pricing | Pricing \| ChatGPT Learn | web | 2026-11-30T01:32:12.513Z | yes |
| https://learn.chatgpt.com/docs/models | Models \| ChatGPT Learn | web | 2026-11-30T01:32:12.880Z | yes |
| https://api-docs.deepseek.com/quick_start/pricing/ | Models & Pricing \| DeepSeek API Docs | web | 2026-11-30T01:32:14.247Z | no |
| https://docs.z.ai/devpack/overview | Overview - Overview - Z.AI DEVELOPER DOCUMENT | documentation | 2026-11-30T01:32:15.510Z | yes |
| https://platform.claude.com/docs/en/models/overview | Models overview - Claude Platform Docs | web | 2026-11-30T01:32:16.373Z | yes |

`records`: 9. `failures`: 1. `truncated`: 7 successful records and 0 failure records. `omitted`: 0 for every helper run.

Failure: https://z.ai/blog/glm-5.4 returned `PROVIDER_UNAVAILABLE`; helper attempts were HTTP `http returned no text`, Crawl4AI `not configured`, Playwright `disabled`. Escalation to the configured Firecrawl MCP succeeded on 2026-11-30 UTC with title `GLM-5.4: Toward Generalized Coding with Our First Loop Transformer`, HTTP 200 and scrapeId `01a22a15-f203-77d1-9573-2e50deb86b32`. That page confirms GLM-5.4, Loop Transformer, 1M-context cost design, 200 tokens/s off-peak and 70-80 tokens/s peak claims, and the “API (Coming Soon)” boundary. BrowserOS authenticated sessions were not used.

Raw helper output: `/tmp/pi-model-fit-reusable-data-search-20261130/01.json` to `10.json`.

## Gates still open

- `entitled`: UNKNOWN for every candidate; a provider login or caller-scoped quota response is required.
- `inference-verified`: NOT RUN; no authorized smoke inference was issued.
- `quota-verified`: UNKNOWN; published plan ceilings are not observed remaining quota.
- 24 canonical cells: only a subset can be populated from the official pages above; benchmark, speed and gateway-route fields remain UNKNOWN.

## Decision

No change to `references/comparison-canon.md` or `references/model-observations.json` is applied. This proposal is the reversible artifact for a later authorized matrix refresh.
