# Canonical model deltas after Gemini 4 and GLM 5.4

Ticket: #45 (wayfinder research). Branch: research/canonical-model-deltas. Every vendor page cited here was read on 2026-11-24. No inference probe was run for this ticket, and no credential, account identifier or token is reproduced.

## Method and evidence rules

Sources read: Google AI Studio model and deprecation pages, Antigravity plans and model pages, the OpenCode Go plan page and docs, Z.ai docs and blog, DeepSeek API pricing, ChatGPT pricing, the Pi.dev provider catalogs, and the project files references/comparison-canon.md, references/plan-allowances.json, references/source-index.json and references/gateway-sync/2026-11-24/.

The four gates stay separate: Pi-listed, entitled, inference-verified, quota-verified. Nothing below closes the entitlement, inference or quota gate for a subscription route. A catalog row is not entitlement, a gateway listing is not inference proof, and a published dollar allowance is not a token quota.

## 1. Verified vendor facts

### Gemini 4 family (Google AI Studio)

| Model | Released | Context | Max output | In/out per 1M | Cached read | Free tier |
|---|---|---|---|---|---|---|
| gemini-4-argon | 2026-10-13 | 1,048,576 | 65,536 sync, 1,048,576 long decode | $2.00/$10.00 to 2026-11-30, then $4.00/$20.00 | $0.10, then $0.20 | No |
| gemini-4-carbon | 2026-11-10 | 1,048,576 | 65,536 / 1,048,576 | $2.00/$10.00 to 2026-11-30, then $4.00/$20.00 | $0.10, then $0.20 | No |
| gemini-4-hydrogen | 2026-11-12 | 1,048,576 | 65,536 / 1,048,576 | $1.50/$7.50 | $0.075 | Yes |
| gemini-4-neon | 2026-11-18 | 1,048,576 | 65,536 / 1,048,576 | $3.00/$15.00 | $0.15 | No |

All four are stable, support thinking and implicit caching only, and do not generate images or audio. Google describes Carbon as the most capable reasoning model, Argon as the cheaper/faster frontier reasoning model, Neon as frontier intelligence with fast end-to-end completion, and Hydrogen as everyday coding and agentic work.

Route shape diverges from the vendor page: the Pi google provider caps gemini-4-argon and gemini-4-carbon at 32,768 max output while Google documents 65,536, and the OpenCode Go listing exposes argon at 65,536. The 32,768 figure is exactly the developer/tests/reviewer output floor, so argon/carbon on the native route have zero headroom.

### Gemini 3.8 Flash

- Released 2026-09-02. The deprecation page states "No shutdown date announced"; Google now labels it the "previous-generation Flash model".
- It is not retiring at the API level. Effective 2026-12-01, gemini-2.5-pro and gemini-2.5-flash API traffic auto-routes to gemini-3.8-flash (and 3.5 Flash-Lite), so its endpoint keeps serving migrated traffic.
- It is retiring on the subscription surface: Antigravity says Gemini 3.8 Flash is leaving on November 30, 2026.

### Antigravity plans

- Free and Google AI Plus: weekly quota; only Gemini 4 Hydrogen is available (plus Gemini 3.8 Flash until November 30, 2026).
- Paid Google AI Pro: Neon, Carbon, Argon and Hydrogen within a shared quota, five-hour refresh plus a weekly limit. Trial Pro entitlements are narrower.
- Google AI Ultra: highest quota, five-hour refresh, full frontier access.
- Official removal list for 2026-11-30: Gemini 4 Argon, Gemini 3.8 Flash, GPT-OSS-120b and the Claude 4.6 models.
- Inside Antigravity, Gemini 4 Neon is documented at up to 512K context (not 1M), with thinking levels low, medium, high and Extra (xhigh). Hydrogen is the default model on Free, Plus and Pro-trial and also supports Extra.

### OpenCode Go

- Plans: Go $10, Go Plus $40, Go Teams $20 per member. Windows: five hours 20 percent, week 50 percent, month 100 percent, one shared allowance.
- Published per-model monthly limits, Go / Go Plus: Gemini 4 Argon $30/$120 (566 estimated requests per 5h); GLM-5.3 $200/$400 (2,640 per 5h); GLM-5.3-Flash $60/$180; GLM-5.2 $60/$180; DeepSeek V4 Pro $15/$60; DeepSeek V4.1 Flash $100/$200. Thirty-two models in total.
- Argon discount: "The 50% discount applies through November 30, 2026."
- Retention on Go: Gemini 4 Argon 55 days; GLM-5.3 and GLM-5.3-Flash 0 days; DeepSeek 0 days with a ZDR agreement valid through 2026-11-30.
- No GLM-5.4 appears in the Go limits table or the Go privacy table.

### GLM-5.4 (Z.ai, 2026-11-23)

- Available to all GLM Coding Plan users; weekly-quota plans receive 1.5x the GLM-5.3 quota.
- The Model API "will be made available upon completion of the security assessment"; the blog lists the API as "Coming Soon" and open weights after safety hardening.
- 1M context, 128K max output, thinking mode, input video/image/text/file. 200 tokens/s off-peak, 70-80 tokens/s at peak.
- No public API price, no model id in Pi, absent from OpenCode Go and from the local gateway catalog.

### DeepSeek

- Direct API names: deepseek-flash is DeepSeek-V4.1-Flash-1017; deepseek-v4-pro is DeepSeek-V4-Pro-0813.
- Both: 1M context, 384K maximum output, thinking default, JSON output, tool calls, Responses and Anthropic APIs.
- Flash accepts images; V4 Pro does not.
- Off-peak/peak per 1M: Flash $0.15/$0.30 input, $0.60/$1.20 output, cache hit $0.003/$0.006; Pro $0.66/$1.32 input, $1.98/$3.96 output, cache $0.022/$0.044. Concurrency 2,500 and 500.
- Legacy names deepseek-v4-flash and deepseek-v4-flash-vision-exp are retired and served by V4.1 Flash at the Flash price.

### OpenAI plans

- Individual plans are Free, Go, Plus and Pro. Pro offers "your choice of 3 usage tiers" (footnote: Pro 100, Pro 200, Pro 500), expanded Codex, GPT-6 Astra as the Pro reasoning model, and GPT-5.6 Sol Pro is Pro-only.
- ChatGPT reasoning context: Plus 256K, Pro 400K. That is the app surface, not the Codex route shape.
- The project file already records Pro as weekly-only with no five-hour Codex limit and tiers at $100/$200/$500.
- No Pi route exists for GPT-5.6 Sol Pro. The openai-codex catalog still exposes ten models.

## 2. Gateway reality (project file evidence)

references/gateway-sync/2026-11-24/sync.json records a live CLIProxyAPI at 2026-11-24T22:46Z with 38 models. Exactly one Gemini 4 route is registered: cliproxyapi/gemini-4-hydrogen-xhigh (1,048,576 context, 65,536 output, low/medium/high/xhigh). No gemini-4-argon, carbon or neon route exists, and no GLM route of any version. gemini-3.8-flash-high and gemini-3.8-flash-tiered are still registered.

## 3. Candidate dispositions

| Candidate | Route | Effort | Billing domain | Gates | Disposition |
|---|---|---|---|---|---|
| Control roles: reviewer, oracle, security, verifier | cliproxyapi/gemini-4-hydrogen-xhigh | xhigh (in the id) | google-antigravity, opaque | gateway-listed; entitlement UNKNOWN; inference NOT RUN; quota UNKNOWN | DEFAULT replacement, pending the separate matrix authorization |
| Gemini 3.8 Flash control route | cliproxyapi/gemini-3.8-flash-high | high (in the id) | google-antigravity, opaque | gateway-listed; entitlement UNKNOWN; inference timed out 2026-11-21; quota UNKNOWN | DATED FALLBACK only, through 2026-11-30 |
| Gemini 4 Argon | cliproxyapi or google | low/medium/high | none on gateway | not gateway-listed; leaves Antigravity 2026-11-30; price doubles 2026-12-01; native route capped at 32K | OBSERVATION ONLY |
| Gemini 4 Carbon | google/gemini-4-carbon | low/medium/high | google-antigravity (paid Pro only) | native route only; 32K cap; entitlement UNKNOWN | OBSERVATION ONLY |
| Gemini 4 Neon | google/gemini-4-neon | low/medium/high/xhigh | google-antigravity (paid Pro or Ultra) | native route only; 512K in Antigravity; entitlement UNKNOWN | OBSERVATION ONLY |
| OpenCode Go Argon | opencode-go/gemini-4-argon | low/medium/high | opencode-go Go, $30 per month | Pi catalog-listed; inference NOT RUN; discount ends 2026-11-30 | FALLBACK candidate for long output, not a default |
| GLM-5.3 | opencode-go/glm-5.3 | low/high/max | opencode-go Go, $200 per month | Pi catalog-listed; local listing UNKNOWN; inference NOT RUN; no gateway route | FALLBACK candidate, not a default |
| GLM-5.3-Flash | opencode-go/glm-5.3-flash | low/high/max | opencode-go Go, $60 per month | same as GLM-5.3 | OBSERVATION ONLY |
| GLM-5.4 | none | unknown | Z.ai GLM Coding Plan, not configured here | no API id, no price, not Pi-listed, not on Go | OBSERVATION ONLY |
| DeepSeek V4.1 Flash | opencode-go/deepseek-v4.1-flash | high | opencode-go Go, $100 per month | unchanged; inference-verified 2026-11-21 | DEFAULT for developer and tests-expert |
| DeepSeek V4 Pro | opencode-go/deepseek-v4-pro | high | opencode-go Go, $15 per month | unchanged; no image input | DEFAULT for contested work only |
| OpenAI Codex models | cliproxyapi/gpt-6.x | per role | openai-codex, opaque | route shape unchanged; plan window depends on the detected tier | NO CHANGE |

## 4. Deltas the canonical files need (after human authorization)

1. Control-role route: replace cliproxyapi/gemini-3.8-flash-high with cliproxyapi/gemini-4-hydrogen-xhigh before 2026-12-01, because the current route loses Antigravity entitlement on that date. This is the only route change the vendor evidence forces.
2. plan-allowances.json: gemini-4-argon retention reads "0 days" but the Go privacy table says 55 days; the 5h estimate reads 440 but the Go page says 566.
3. Add the now-published Go allowances for GLM-5.3 ($200), GLM-5.3-Flash ($60), GLM-5.2 ($60) and Gemini 4 Argon ($30, already present).
4. comparison-canon.md 6b: gpt-6-astra is $10/$50 and gpt-5.6-sol is $4/$20 in the Pi catalog, not $8/$40 and $2/$10.
5. Record that gemini-4-argon and gemini-4-carbon carry a 65,536 vendor output limit but a 32,768 Pi route limit; do not present 65.5K for the native route.
6. Record the 2026-12-01 Argon and Carbon price change as a dated constraint, not only as an Argon rollback footnote.
7. OpenAI plan label: "Plus (opaque)" is wrong if the detected plan is Pro; Pro has no five-hour Codex limit. Re-read the plan instead of assuming.
8. Split the Gemini 3.8 Flash status into its two facts: API has no shutdown date; the Antigravity surface removes it on 2026-11-30.

## 5. Contradictions found

- plan-allowances.json says Argon retention 0 days; the Go privacy table says 55 days.
- comparison-canon.md 6b lists gpt-6-astra at $8/$40 and gpt-5.6-sol at $2/$10; the Pi catalog says $10/$50 and $4/$20.
- The ticket premise calls Gemini 3.8 Flash retiring; Google publishes no shutdown date. Only the Antigravity surface retires it.
- comparison-canon.md 3b attributes the December price doubling to Argon alone; Carbon has the identical schedule.

## 6. Open items (UNKNOWN)

- The local google-antigravity plan tier: it decides whether Carbon and Neon are usable at all, and whether 3.8 Flash survives past 2026-11-30 for this account.
- Whether cliproxyapi/gemini-4-hydrogen-xhigh actually answers: inference NOT RUN, probes forbidden here.
- Whether GLM-5.3 is Pi-listed locally and routable on the Go key: pi --list-models was not executed here.
- GLM-5.4 API model id and price: not published.
- The OpenAI plan actually attached to the local Codex account: plan.mjs was not run here.
- Whether the gateway will register Carbon or Neon.

## Sources (accessed 2026-11-24)

- https://ai.google.dev/gemini-api/docs/models
- https://ai.google.dev/gemini-api/docs/deprecations
- https://aistudio.google.com/docs/models/gemini-4-argon
- https://aistudio.google.com/docs/models/gemini-4-carbon
- https://aistudio.google.com/docs/models/gemini-4-hydrogen
- https://aistudio.google.com/docs/models/gemini-4-neon
- https://www.antigravity.google/docs/plans
- https://antigravity.google/docs/models
- https://opencode.ai/docs/console/go/
- https://opencode.ai/console/go
- https://docs.z.ai/guides/llm/glm-5.4
- https://z.ai/blog/glm-5.4
- https://api-docs.deepseek.com/quick_start/pricing
- https://openai.com/chatgpt/pricing/
- https://pi.dev/api/models/providers/google
- https://pi.dev/api/models/providers/opencode-go
- https://pi.dev/api/models/providers/openai-codex
- Project files: references/comparison-canon.md, references/plan-allowances.json, references/source-index.json, references/gateway-sync/2026-11-24/
