# Source index - 2026-11-21 / 2026-11-22

One row per consulted source. `verification` describes whether the URL was actually opened; it is not entitlement, inference or quota evidence. Search snippets are never treated as opened sources. The machine-readable recurring registry remains `source-index.json`; this file is the human-readable evidence index requested for this refresh.

| URL | Consulted | Type | Model | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://models.dev/api.json | 2026-11-21 | repo JSON ufficiale | glm-5.2, glm-5.3, mimo-v2.5, mimo-v2.5-pro, mimo-v2.6-flash, mimo-v2.6-pro, deepseek-v4.1-flash | `opencode-go/glm-5.2` and `xiaomi/mimo-v2.5`, `xiaomi/mimo-v2.5-pro` carry `"status":"deprecated"`; canonical ids and prices/limits extracted for the live sync | opened via HTTP 200 (6.8 MB); 27 gateway ids matched | high for deprecation status and metadata, not for CLIProxyAPI entitlement |
| https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | 2026-11-21 | repo JSON ufficiale | glm-5.2, mimo-v2.5, deepseek-v4.1-flash | `scaleway/glm-5.2` has `successor_model: zai/glm-5.3` and `deprecation_date: 2026-11-16`; `aiand/zai-org/glm-5.2` points to `glm-5.3` with `2026-10-27` | opened via HTTP 200 (5.1 MB) | high for successor mapping, not for gateway entitlement |
| https://opencode.ai/inference/go/v1/models | 2026-11-21 | repo JSON ufficiale | glm-5.2, glm-5.3, mimo-v2.5, mimo-v2.6-flash, mimo-v2.6-pro | Current Go catalog of 31 ids contains GLM-5.3, MiMo V2.6 Flash/Pro, no GLM-5.2 and no MiMo V2.5 ids | opened via HTTP 200 (42 KB) | high for current catalog membership |
| https://docs.opencode.ai/docs/go/ | 2026-11-21 | account ufficiale | GLM-5.3, GLM-5.3-Flash, MiMo-V2.6-Pro, MiMo-V2.6-Flash, DeepSeek V4.1 | Official Go plan page lists GLM-5.3, GLM-5.3-Flash and MiMo V2.6 models, and no GLM-5.2 or MiMo V2.5 row; GLM-5.3 has elevated usage limits through 2026-11-22 | opened via HTTP 200 after redirect | high for current availability; absence is not a formal deprecation notice |
| https://mimo.mi.com/docs/en-US/updates/deprecate | 2026-11-21 | account ufficiale | mimo-v2.5, mimo-v2.5-pro, mimo-v2.6-flash, mimo-v2.6-pro | "Deprecated model on 2026.10.21"; mimo-v2.5-pro replaced by mimo-v2.6-pro, mimo-v2.5 by mimo-v2.6-flash, at 10:00 October 21 2026 UTC+8 | opened via HTTP 200, exact table read | high |
| https://mimo.mi.com/deprecate | 2026-11-21 | account ufficiale | mimo-v2.6-pro | Official MiMo home page advertises the V2.6 series and flagship mimo-v2.6-pro | opened via HTTP 200 | high |
| https://arena.ai/leaderboard/chat/text?license=open-source | 2026-11-21 | LLM Arena | Gemini 4 Carbon/Argon/Neon, Claude Opus 5.5, Claude Fable 5.2, Claude Opus 4.6, Gemini 3.8 Flash | Rendered Text Arena rows include Gemini 4 Carbon 1,527 and Gemini 3.8 Flash 1,497; the `license=open-source` filter state is not confirmed because proprietary rows are present | HTTP 403 via HTTP client and Firecrawl; HTTP 200 via BrowserOS Chromium | high for rendered rows, UNCONFIRMED for filter |
| https://www.reddit.com/r/opencode/comments/1vo9j8l/opencode_go_15_is_now_the_standard/ | 2026-11-21 | Reddit | NOT READ: no claim used | Only title/metadata was returned; the comment body was blocked and is not used as evidence | Firecrawl metadata only, direct client HTTP 403; BODY NOT READ | UNCONFIRMED, excluded |
| https://artificialanalysis.ai/models | 2026-11-21 | benchmark | index methodology, gpt-6-sol, gpt-6-luna, deepseek-v4.1-flash | Intelligence Index v5.0.1 uses 9 evaluations; FAQ reports Claude Fable 5.2 at 65 across 126 models; speed rows average each endpoint over the past 5 days and benchmark every 6 hours | opened via HTTP 200 in this pass; stored canon numbers predate v5.0.1 | high for methodology, stale for old numeric cells |
| https://llmbenchmark.ai | 2026-11-21 | benchmark | Claude Fable 5.2, Gemini 4 Neon/Carbon, GPT-6.2 Sol, GPT-6.1 Sol, DeepSeek V4.1 Flash | Board refreshed daily from 32 public sources, data dated 2026-11-21; Fable 5.2 leads at 89.5, GPT-6.2 Sol 79.9, DeepSeek V4.1 Flash 70.1 | opened via HTTP 200 in this pass and again in parent | high for board date and rows shown |
| https://llmbenchmark.ai/data/dataset.json | 2026-11-21 | repo JSON ufficiale | machine-readable benchmark dataset | Payload begins with `{"models":[...]}` and includes `pricing.inputPerM`, `outputPerM`, `contextLength` and `releasedAt` | HTTP 200, 28,866,041 bytes; range read confirmed shape; full parse not performed | medium, shape only |
| https://platform.claude.com/docs/en/models/overview | 2026-11-21 | account ufficiale | Claude Sonnet 4.6, Claude Opus 4.6 Thinking | Official Claude model overview; gateway Claude routes remain a separate entitlement question | opened via HTTP 200 | high for documentation, none for local quota |
| https://api-docs.deepseek.com/ | 2026-11-21 | account ufficiale | deepseek-v4.1-flash, deepseek-v4-pro | Official DeepSeek API documentation | opened via HTTP 200 | high for documentation |
| https://developers.openai.com/api/docs/models | 2026-11-21 | account ufficiale | gpt-6-luna, gpt-6-sol, gpt-6.2-sol | Official OpenAI API model list | opened via HTTP 200 | high for documentation |
| https://ai.google.dev/gemini-api/docs/models | 2026-11-21 | account ufficiale | gemini-3.5-flash-lite, gemini-3.8-flash | Official Gemini model list; does not prove Antigravity account entitlement | opened via HTTP 200 after redirect | high for documentation |
| https://x.com/opencode/status/2124265178267005017 | 2026-11-22 | X | GLM-5.3 and DeepSeek V4.1 Flash | Official promotional claim: both models 60% off in OpenCode, posted 2026-11-21 22:14 | opened via BrowserOS; WEAK social signal | low, promotional only |
| https://x.com/opencode/status/2123106127030210786 | 2026-11-22 | X | Hy4 flash | Official promotional claim: free exclusively on OpenCode for next 10 days, posted 2026-11-18 | opened via BrowserOS; WEAK social signal | low, promotional only |
| X other official accounts (@XiaomiMiMo, @AnthropicAI, @OpenAI, @GoogleDeepMind) | 2026-11-21 | X | NOT OPENED: no claim used | No post was opened; no X-derived claim is used as evidence | search executed only; NOT OPENED | UNCONFIRMED, excluded |

## Deprecation and replacement verdicts

| Model | Local runtime evidence | Independent source 1 | Independent source 2 | Verdict |
|---|---|---|---|---|
| `opencode-go/glm-5.2` | HTTP 410 `ModelDeprecated`, body says use `glm-5.3` (mass probe 2026-11-21) | models.dev status `deprecated` plus LiteLLM successor `zai/glm-5.3` dated 2026-11-16 | OpenCode Go page and catalog JSON list GLM-5.3 and omit 5.2 | CONFIRMED. Replace with `glm-5.3`. |
| `opencode-go/mimo-v2.5` | HTTP 410 `ModelDeprecated` | models.dev status `deprecated` for `xiaomi/mimo-v2.5` | Xiaomi official deprecation table and OpenCode catalog JSON list V2.6 Flash, not V2.5 | CONFIRMED. Replace with `mimo-v2.6-flash`. |
| `opencode-go/mimo-v2.5-pro` | HTTP 410 `ModelDeprecated` | models.dev status `deprecated` for `xiaomi/mimo-v2.5-pro` | Xiaomi official deprecation table and OpenCode catalog JSON list V2.6 Pro, not V2.5 Pro | CONFIRMED. Replace with `mimo-v2.6-pro`. |
| `glm-5.3`, `glm-5.3-flash`, `mimo-v2.6-flash`, `mimo-v2.6-pro` | all answered the bounded probe | OpenCode Go page and catalog JSON list them | Xiaomi official page for MiMo V2.6; models.dev JSON for GLM rows | CONFIRMED as current catalog models |
| `gpt-6-chat-thinking`, `codex-auto-review`, `gemini-3.8-flash-tiered`, `gemini-3.8-flash-high`, `gpt-oss-120b-medium` | present in live gateway catalog; Gemini route returned 429/403 | exact suffixed ids absent from models.dev and LiteLLM; base ids `gemini-3.8-flash` and `gpt-oss-120b` exist with those values as effort levels | none | UNCONFIRMED as standalone public model identities; gateway-local effort aliases only |

## Canonical inputs for future comparisons

Per the human instruction, the saved sources below are the canonical inputs for future comparisons, model association and canonical matrix updates. Do not silently replace them with a new page or a search snippet; add a new opened source here first.

- Official JSON catalogs: `https://models.dev/api.json`, `https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json`, `https://opencode.ai/inference/go/v1/models`, Pi.dev provider endpoints.
- Official vendor docs: OpenAI models/pricing, Anthropic models/pricing, Google Gemini models/pricing, OpenCode Go docs.
- Benchmark operators: `https://artificialanalysis.ai/models`, `https://www.tbench.ai/leaderboard`, `https://llmbenchmark.ai`, `https://llmbenchmark.ai/data/dataset.json`, and `https://arena.ai/leaderboard/chat/text?license=open-source` via BrowserOS.
- Local measurement: `references/benchmarks/2026-11-21/` raw and summary files, with the fixed rules in `matching-types.md`.
- Community channels (Reddit/X) remain low-confidence inputs and never override the official and measured sources above.

## Reconciliation outcomes before canonical matrix updates

- D1: RESOLVED. Canon context/output cells are Pi/CLIProxyAPI route metadata (272K/200K examples); vendor limits are separate (1.05M GPT, 1M Claude). Never present a route cap as a vendor API limit.
- D2: RESOLVED. OpenAI Luna prices are tier-scoped: Standard $0.10/$0.50, Batch/Flex $0.05/$0.25, Fast $0.20/$1.00; above 272K input tokens use 2x input and 1.5x output.
- D3: RESOLVED. Artificial Analysis v5.0.1 reproduces 55 for GPT-6.1 Sol and 28 for GPT-6 Luna; GPT-6 Sol is 44. Older-index cells must be re-captured or dropped.
- D4: PARTIALLY RESOLVED. llmbenchmark board 2026-11-21 reproduces overall 79.9 and coding 83.1 for GPT-6.2 Sol; one board column remains unidentified and stays UNKNOWN.
- D5: RESOLVED. Arena is reachable via BrowserOS after cookie consent; the `License Open Source` chip is present and rendered rows are open-weights. Anonymous HTTP/Firecrawl 403 is a client-capability result, not site policy.
- D6: RESOLVED. `dev.opencode.ai`, `docs.opencode.ai` and `opencode.ai/docs/console/go` render identical bodies; pin `https://opencode.ai/docs/console/go/` and treat the others as aliases.

## Open items

- Arena was opened via BrowserOS with the filter state recorded; anonymous clients still receive 403. Reddit body reading remains BLOCKED by the JS challenge, so the Reddit row is used only as a weak hypothesis.
- Two @opencode posts were opened via BrowserOS and are recorded as WEAK promotional signals; no other official X post was opened. X-derived claims never override official, catalog or measured evidence.
- Public JSON catalogs still contain retired ids, but now mark the relevant GLM and MiMo rows `deprecated` and point to successors. Runtime 410 and the vendor pages agree; catalog rows establish metadata, not CLIProxyAPI entitlement.
- Effort-suffixed gateway ids such as `gemini-3.8-flash-high` and `gpt-oss-120b-medium` are not standalone public model ids. The underlying model ids exist with those effort values, so the gateway suffixes stay UNCONFIRMED as external model identities.
- Artificial Analysis v5.0.1 and llmbenchmark 2026-11-21 supply dated claims, but no exact-ID task-matched benchmark was read for every selected catalog addition; benchmark superiority remains UNVERIFIED where not measured.

## 2026-11-22 official vendor expansion

Added after the data-search gate was restored. Every URL below was re-verified via the anonymous Firecrawl container unless noted. These are vendor/route claims, not proof of CLIProxyAPI entitlement, inference, quota or account access. The machine-readable `source-index.json` carries the same ids and full scope metadata.

| URL | Consulted | Type | Model | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://docs.z.ai/guides/llm/glm-5.3 | 2026-11-22 | official docs | glm-5.3 | 1M context, 128K max output, low/high/max effort, reasoning always on, text-only | HTTP 200, title and body read | high for vendor claim |
| https://docs.z.ai/guides/vlm/glm-5.3-flash | 2026-11-22 | official docs | glm-5.3-flash, glm-5.3-flashx | 1M context, 128K output, low/high/max effort, multimodal | HTTP 200, title read | high; page covers Flash and FlashX |
| https://mimo.mi.com/docs/en-US/quick-start/summary/model | 2026-11-22 | official docs | mimo-v2.6-flash, mimo-v2.6-pro | V2.6 current, 1M context, 128K output, deep thinking; named levels and prices NOT FOUND | HTTP 200 after redirect | high for limits |
| https://platform.kimi.ai/docs/guide/kimi-k3-1-pro-quickstart | 2026-11-22 | official docs | kimi-k3.1-pro | 1,048,576 context, 131,072 default / up to 1,048,576 output, low/high/max, always thinking | HTTP 200 | high |
| https://platform.kimi.ai/docs/guide/kimi-k3-quickstart | 2026-11-22 | official docs | kimi-k3 | 1,048,576 context, 131,072 default / up to 1,048,576 output, low/high/max | HTTP 200 | high |
| https://platform.kimi.ai/docs/models | 2026-11-22 | official docs | kimi family | Current model list and retirement context for K2.7 | HTTP 200 | high |
| https://platform.kimi.ai/docs/pricing/chat | 2026-11-22 | official pricing | kimi-k3.1-pro, kimi-k3, kimi-k2.7-code | Chat inference prices; K2.7 closed to new users, retirement expected late Dec 2026 | HTTP 200 after redirect | high |
| https://www.alibabacloud.com/help/en/model-studio/qwen3-7-plus | 2026-11-22 | official docs | qwen3.7-plus | 1M context, 131,072 output, thinking mode; named effort levels NOT FOUND | HTTP 200 | high |
| https://www.alibabacloud.com/help/en/model-studio/qwen3-8-max | 2026-11-22 | official docs | qwen3.8-max | 1M context, 131,072 output, thinking mode; named effort levels NOT FOUND | HTTP 200 | high |
| https://www.alibabacloud.com/help/en/model-studio/qwen3-8-flash | 2026-11-22 | official docs | qwen3.8-flash | 1M context, 131,072 output, thinking mode; named effort levels NOT FOUND | HTTP 200 | high; contradicts canon effort cells |
| https://www.alibabacloud.com/help/en/model-studio/qwen4-max | 2026-11-22 | official docs | qwen4-max | 1M context, 131,072 non-thinking / 262,144 thinking output, low/high/xhigh | HTTP 200 | high |
| https://platform.minimax.io/docs/pricing/overview | 2026-11-22 | official pricing | minimax-m3, minimax-m3.1-flash | Tier-scoped prices; M3.1 flash $0.15/$0.60 per 1M | HTTP 200 after redirect | high |
| https://platform.minimax.io/docs/guides/text-generation | 2026-11-22 | official docs | minimax-m3, minimax-m3.1-flash | M3 thinking off by default; M3.1 mandatory thinking, low/medium/high/xhigh/max | HTTP 200 | high |
| https://platform.minimax.io/docs/api-reference/models/anthropic/list-models | 2026-11-22 | official docs | minimax-m3 family | Anthropic-compatible model list | HTTP 200 | medium; older "anthropic-api" paths not recovered |
| https://longcat.ai/platform/docs | 2026-11-22 | official docs | longcat-2.0, longcat-2.5-free | Supported-model and endpoint docs; no verifiable per-model pricing page recovered | HTTP 200 | medium for availability, low for pricing |
| https://platform.stepfun.ai/docs/en/guides/models/step-5-preview | 2026-11-22 | official docs | step-5-preview | 1M context, 64K output, low/medium/high, text+image+video | HTTP 200 | high; price UNKNOWN |
| https://www.tencentcloud.com/document/product/1300/80695 | 2026-11-22 | official docs | hy3, hy4, hy4-preview, hy4-flash | Hy3 256K/128K; Hy4 1M/64K and vision; effort and price NOT FOUND | HTTP 200 | high |
| https://docs.x.ai/developers/models/grok-4.7.md | 2026-11-22 | official docs | grok-4.7 | 500K context, tiered $2/$6 and $4/$12, low/medium/high/xhigh; max output NOT FOUND | HTTP 200 markdown, body read | high; canon 500K output unsupported |
| https://reflection.ai/beam-model-card | 2026-11-22 | official model card | beam-free | Beam model card, 1M context, 131,072 output, mandatory reasoning | HTTP 200 | high for limits, vendor price NOT VERIFIED |
| https://developers.reflection.ai/models | 2026-11-22 | official docs | beam-free | Reflection model documentation | HTTP 200 | high for identity |
| https://pi.dev/models/opencode-go/iceman-contributor-free | 2026-11-22 | route catalog | iceman-contributor-free | 262,144 context and 131,072 output on the $0 Go route; lab undisclosed | HTTP 200 | medium; route claim only |
| https://pi.dev/models/opencode-go/hy4-flash | 2026-11-22 | route catalog | hy4-flash | 1,048,576 context, 65,536 output, off/high effort, $0 route | HTTP 200 | medium; route claim only |
| https://pi.dev/models/opencode-go/beam-free | 2026-11-22 | route catalog | beam-free | 1,048,576 context, 131,072 output, max/xhigh/high/medium/low, $0 route | HTTP 200 | high for route limits |
| https://aistudio.google.com/docs/models/gemini-4-argon | 2026-11-22 | official docs | gemini-4-argon | 1,048,576 unified context, 65,536 streaming output, low/medium/high | HTTP 200 | high |
| https://aistudio.google.com/docs/pricing | 2026-11-22 | official pricing | gemini-4-argon | $2/$10 until 2026-11-30, then $4/$20 | HTTP 200 | high; time-bound |
| https://aistudio.google.com/docs/thinking | 2026-11-22 | official docs | gemini-4-argon | Thinking/effort contract | HTTP 200 | high |
| https://x.com/opencode/status/2124265178267005017 | 2026-11-22 | X weak social | glm-5.3, deepseek-v4.1-flash | Promotional claim: both models 60% off | BrowserOS read; anonymous Firecrawl blocked | low, WEAK social only |
| https://x.com/opencode/status/2123106127030210786 | 2026-11-22 | X weak social | hy4-flash | Promotional claim: free exclusively on OpenCode for 10 days | BrowserOS read; anonymous Firecrawl blocked | low, WEAK social only |
| https://www.reddit.com/r/opencode/comments/1vo9j8l/opencode_go_15_is_now_the_standard/ | 2026-11-22 | Reddit weak social | NOT READ | Title only; body behind JS challenge | metadata only, BODY NOT READ | excluded |

`references/model-observations.json` was intentionally left unchanged: its schema stores Artificial Analysis throughput/index observations, and this pass produced no value that fits those fields without inventing a mapping.

## 2026-11-22 subscription-aware fit pass

Second 2026-11-22 pass, run after the full local fit stack (`/tmp/fit-run`) and the gateway sync in `references/gateway-sync/2026-11-22/`. Rows below add the pricing, plan, model-ID, feedback and vekexasia sources used by `reports/2026-11-22-subscription-fit.md`. Nothing here proves CLIProxyAPI entitlement, inference success or remaining quota.

| URL | Consulted | Type | Model | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://api-docs.deepseek.com/quick_start/pricing | 2026-11-22 | official pricing | deepseek-v4.1-flash, deepseek-v4-pro | V4.1 Flash 1M context / 384K output, $0.15/$0.60 off-peak and $0.30/$1.20 peak, cache $0.003/$0.006; V4 Pro $0.66/$1.98 off-peak and $1.32/$3.96 peak, cache $0.022/$0.044; peak windows 01-04 and 06-10 UTC Mon-Fri | HTTP 200, body read | high for vendor prices and windows |
| https://opencode.ai/docs/console/go/ | 2026-11-22 | official pricing / plans | opencode-go Go tiers | Go $10/month, Go Plus $40/month, Teams $20 per member per month; windows 5h = 20%, week = 50%, month = 100%; DeepSeek V4.1 Flash $100/month on Go and $200 on Plus; V4 Pro $15 and $60 | HTTP 200, body read | high for published allowance accounting |
| https://opencode.ai/inference/go/v1/models | 2026-11-22 | official catalog | beam-free, hy4-flash, iceman-contributor-free, longcat-2.5-free | Verified free routes: beam-free 1M/131K, hy4-flash 1M/65K with effort none/high, iceman-contributor-free 262K/131K, longcat-2.5-free 1M/256K | HTTP 200, catalog parsed | high for listing; entitlement, inference and quota UNKNOWN |
| https://ai.google.dev/gemini-api/docs/models | 2026-11-22 | official catalog | gemini-4-argon, gemini-3.8-flash | Gemini 4 Argon 1M context / 64K output with low/medium/high; Gemini 3.8 Flash $0.75/$3.75 through 2026-12-31 then $1.50/$7.50, free tier available | HTTP 200 after redirect | high for vendor claims |
| https://aistudio.google.com/docs/pricing | 2026-11-22 | official pricing | gemini-4-argon | $2/$10 until 2026-11-30, then $4/$20 | HTTP 200 | high; intro price is time-bound |
| https://developers.openai.com/api/docs/models | 2026-11-22 | official catalog | gpt-6.2-sol | GPT-6.2 Sol 1.05M context / 128K output, $2/$10, effort low through max | HTTP 200 | high for vendor claims |
| https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions | 2026-11-22 | official catalog | claude family | Pinned model IDs are snapshots; infrastructure changes can alter behaviour | HTTP 200, body read | high for the versioning policy, none for quota |
| https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md | 2026-11-22 | gateway docs | CLIProxyAPI routes | `/models/accessible` proves caller-scoped routing permission only | HTTP 200 | high for the contract; entitlement inference UNKNOWN |
| https://github.com/router-for-me/CLIProxyAPI/blob/main/docs/management-api-v8.md | 2026-11-22 | gateway docs | CLIProxyAPI routes | `/billing` describes gateway spend, not upstream subscription quota; no public upstream weekly quota | HTTP 200 | high for the contract; quota UNKNOWN |
| https://github.com/openai/codex/issues/62195 | 2026-11-22 | GitHub issue (community) | gpt-6.2-sol, gpt-6.1-sol | Task regression of GPT-6.2 Sol against 6.1, dated 2026-11-18, labels `bug` and `model-behavior` | HTTP 200, issue body and labels read | medium; single field report, no vendor acknowledgement |
| https://www.eesel.ai/blog/gpt-6-2-sol-review | 2026-11-22 | review (community) | gpt-6.2-sol, gpt-6.1-sol | Coding Agent Index 3 points below 6.1, SWE-Atlas-QnA -14, cost and time improved; dated 2026-11-18 | HTTP 200, body read | medium; secondary review, not a primary index capture |
| https://thenewstack.io/astra-hides-coding-failures/ | 2026-11-22 | press (community) | gpt-6.2-astra | OpenAI tests show GPT-6.2 Astra about 2x as likely to hide coding failures; dated 2026-11-17 | HTTP 200, body read | medium; concerns Astra, not Sol |
| https://discuss.ai.google.dev/t/how-bad-is-gemini-4-argon/190009 | 2026-11-22 | forum (community) | gemini-4-argon, gemini-3.8-flash | Argon only about 1.2x Gemini 3.8 Flash with underwhelming coding; thread 2026-10-16 to 2026-11-05 | HTTP 200, body read | WEAK |
| https://www.reddit.com/r/ClaudeCode/comments/1xxi29c/wtf_happened_to_opus_55/ | 2026-11-22 | Reddit (community) | claude-opus-5-5 | Contested reports of Opus 5.5 degradation around 2026-11-16 | HTTP 200, body read | WEAK, contested |
| https://news.ycombinator.com/item?id=49897054 | 2026-11-22 | Hacker News (community) | gpt-6.1-sol, gpt-6.2-sol | Coding feedback on 6.1 and 6.2, dated 2026-11-20 | HTTP 200, body read | WEAK |
| https://x.com/JamesMalsawm/status/2123755745367695693 | 2026-11-22 | X (community) | gpt-6.1-sol, gpt-6.2-sol | Coding feedback on 6.1 and 6.2, dated 2026-11-20 | public post read | WEAK |
| https://vekexasia.github.io/pi-extensible-workflows/roles.html | 2026-11-22 | author docs | NOT MODEL-SPECIFIC | Role files are model-agnostic; effort is written as suffix `provider/model:high`; aliases resolve from settings; no public explicit model list | HTTP 200, body read | high for the mechanism, none for a model choice |
| https://vekexasia.github.io/pi-extensible-workflows/subagents.html | 2026-11-22 | author docs | NOT MODEL-SPECIFIC | Same effort-suffix and alias-resolution contract for subagents | HTTP 200, body read | high for the mechanism, none for a model choice |
| https://github.com/vekexasia/dotfiles | 2026-11-22 | GitHub (community) | NOT READ | HTTP 404: no public repository at this URL | HTTP 404 | excluded; a 404 is not evidence that no model list exists |

Vekexasia outcome: no vekexasia-endorsed model can be cited. The published documentation is model-agnostic and its model choice lives in private settings, so the comparison is limited to the mechanism (role + `provider/model:effort` + alias), which matches this repository's own contract.

Open items after this pass: remaining live allowance per opaque plan; upstream weekly quota for Anthropic, Google and Codex; entitlement, inference and quota for the four free OpenCode Go routes; whether the Argon and GPT-6.2 feedback survives a task-matched measurement.

## 2026-12-06 official provider resource index

Requested per-provider official resource sweep. Every URL below was opened in this pass with a bounded HTTP GET (status recorded) from the operator host. None of them proves local entitlement, inference success or quota; a catalog row is metadata only. Rows marked `route catalog` describe Pi's own route metadata, not the vendor API.

### Pi.network (Pi harness) catalogs

| URL | Consulted | Type | Provider | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://pi.dev/api/models/providers/openai-codex | 2026-12-06 | route catalog JSON | openai-codex | 10 model entries with `contextWindow`, `maxTokens`, `cost`, `thinkingLevelMap` | HTTP 200, 7,864 bytes, parsed | high for Pi metadata |
| https://pi.dev/api/models/providers/anthropic | 2026-12-06 | route catalog JSON | anthropic | 16 entries, includes `promptCache` and `inputLimits` fields | HTTP 200, 11,486 bytes, parsed | high for Pi metadata |
| https://pi.dev/api/models/providers/google | 2026-12-06 | route catalog JSON | google | 24 entries, no `thinkingLevelMap` on the sampled row | HTTP 200, 14,887 bytes, parsed | high for Pi metadata |
| https://pi.dev/api/models/providers/opencode-go | 2026-12-06 | route catalog JSON | opencode-go | 31 entries with `thinkingLevelMap` | HTTP 200, 18,193 bytes, parsed | high for Pi metadata |
| https://pi.dev/api/models/providers/ | 2026-12-06 | route catalog JSON | all | Root index still returns 501; per-provider endpoints are the working contract | HTTP 501 | unresolved, use per-provider URLs |

### OpenAI / Codex

| URL | Consulted | Type | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|
| https://developers.openai.com/api/docs/models | 2026-12-06 | official docs | Model IDs, context, output and capability table | HTTP 200 | high for vendor claims |
| https://developers.openai.com/api/docs/pricing | 2026-12-06 | official pricing | API input/output/cache prices | HTTP 200 | high, separate from ChatGPT/Codex subscription quota |
| https://pi.dev/api/models/providers/openai-codex | 2026-12-06 | Pi route catalog | Pi-side limits and prices for the Codex routes | HTTP 200 | high for route metadata |

### Anthropic / Claude

| URL | Consulted | Type | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|
| https://platform.claude.com/docs/en/models/overview | 2026-12-06 | official docs | Claude model family and limits | HTTP 200 | high |
| https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions | 2026-12-06 | official docs | Pinned snapshot IDs and versioning policy | HTTP 200 | high |
| https://www.anthropic.com/pricing | 2026-12-06 | official pricing | Claude plan and API pricing | HTTP 200 | high, subscription quota still opaque |
| https://pi.dev/api/models/providers/anthropic | 2026-12-06 | Pi route catalog | Pi-side limits, prices, prompt-cache metadata | HTTP 200 | high for route metadata |

### OpenCode Go (subscription route)

| URL | Consulted | Type | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|
| https://opencode.ai/inference/go/v1/models | 2026-12-06 | official catalog JSON | 31 Go model ids, the subscription route catalog | HTTP 200 | high for listing |
| https://opencode.ai/docs/console/go/ | 2026-12-06 | official pricing / plans | Go $10, Go Plus $40, Teams $20/member; 5h 20% / week 50% / month 100% windows | HTTP 200 | high for published allowance accounting |
| https://pi.dev/api/models/providers/opencode-go | 2026-12-06 | Pi route catalog | Pi-side limits, prices, thinking levels | HTTP 200 | high for route metadata |

### OpenCode Console (direct, includes free models)

| URL | Consulted | Type | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|
| https://opencode.ai/inference/v1/models | 2026-12-06 | official catalog JSON | 110 model ids including the free set; `tinsel-alpha-free` = 1,048,576 context, 524,288 output, cost 0, `responses` API, input modalities text/image/video/audio/pdf | HTTP 200, 142,802 bytes, parsed | high for listing |
| https://opencode.ai/docs/console/models | 2026-12-06 | official pricing page | Console USD per 1M token prices; free models are limited-time and region-limited; Tinsel Alpha Free retains requests 30 days and is not used for training | HTTP 200 | high for the claim |
| https://opencode.ai/docs/console/api/models | 2026-12-06 | official API docs | `GET https://opencode.ai/inference/v1/models`, optional Bearer key, response includes limits, capabilities, modalities, pricing | HTTP 200 | high |
| https://opencode.ai/docs/console/api/inference/ | 2026-12-06 | official API docs | Inference endpoints under `/inference/openai/v1` and `/inference/go/openai/v1` | HTTP 200 | high |

### Tinsel Alpha Free reachability from this host

The free model is catalog-listed and the OpenCode key is accepted by the endpoint, but both direct probes returned a region block. This is an availability result, not a pricing or entitlement result.

| Probe | Endpoint | Result |
|---|---|---|
| `POST /inference/openai/v1/responses`, model `tinsel-alpha-free` | OpenCode Console | HTTP 403 `RegionError: This model is not available in your country` |
| `POST /inference/openai/v1/chat/completions`, model `tinsel-alpha-free` | OpenCode Console | HTTP 403 `RegionError: This model is not available in your country` |
| `opencode run -m opencode/tinsel-alpha-free` | OpenCode CLI | same error rendered in the TUI |
| `GET /v1/models` on the authenticated CLIProxyAPI gateway | local gateway | 100 models, zero `tinsel` ids |

Consequence for routing: Tinsel Alpha Free cannot be assigned to any alias or role on this host, and it cannot appear through CLIProxyAPI, because the gateway's `opencode-go` block is pinned to the Go base URL and an explicit four-model allowlist. The block is a region restriction enforced upstream, so a gateway configuration change would not remove it.

## 2026-12-07 community benchmark input

| URL | Consulted | Type | Provider | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://www.reddit.com/r/opencode/s/Y8c5mTpFhP | 2026-12-07 | community benchmark | OpenCode free tier | 10 free models, 15 Codeforces problems rated 2400-3400, hidden stdin/stdout tests, Tinsel Alpha 11/15 and DeepSeek V4.1 Flash 10/15 at the top | post and author replies read; structured copy at `references/community-benchmarks/2026-12-07-opencode-free-codecontests.json` | weak as a ranking, useful as a hypothesis: single run, 15 problems, no temperature control, not reproduced here |

## 2026-12-14 MI-12 canonical regeneration sources

| Source id | URL | Consulted | Exact claim used | Verification | Confidence |
|---|---|---:|---|---|---|
| `mi06-pi-catalog-2026-12-14` | https://pi.dev/api/models/providers/{provider} | 2026-12-14 | Pi model catalog and route metadata | provider retrieval completed | high for Pi metadata; no entitlement proof |
| `mi06-opencode-go-catalog-2026-12-14` | https://opencode.ai/inference/go/v1/models | 2026-12-14 | Current Go rows and retired Go ids | catalog retrieved | high for listing; no Italy or entitlement proof |
| `mi06-openai-models-2026-12-14` | https://developers.openai.com/api/docs/models | 2026-12-14 | GPT-6.3 Astra API metadata | official model page retrieved | high for API catalog; no Codex entitlement proof |
| `mi06-google-models-2026-12-14` | https://ai.google.dev/gemini-api/docs/models | 2026-12-14 | Gemini 4 Argon/Carbon lifecycle | official model page retrieved | high for vendor docs; no Antigravity entitlement proof |
| `mi06-anthropic-models-2026-12-14` | https://platform.claude.com/docs/en/models/overview | 2026-12-14 | Claude candidate model inventory | official model page retrieved | high for vendor docs; no native entitlement proof |
| `mi06-mimo-deprecations-2026-12-14` | https://mimo.mi.com/docs/en-US/updates/deprecate | 2026-12-14 | MiMo V2.5/V2.5 Pro replacement by V2.6 | official deprecation table retrieved | high |
| `mi02-google-ai-plans-2026-12-14` | https://one.google.com/about/google-ai-plans | 2026-12-14 | Google AI plans pricing (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-antigravity-plans-2026-12-14` | https://antigravity.google/docs/plans | 2026-12-14 | Antigravity plans documentation (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-claude-pricing-it-2026-12-14` | https://claude.com/it/pricing | 2026-12-14 | Claude pricing, Italian locale (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-claude-pricing-2026-12-14` | https://claude.com/pricing | 2026-12-14 | Claude pricing (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-chatgpt-pricing-2026-12-14` | https://chatgpt.com/pricing | 2026-12-14 | ChatGPT pricing (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-chatgpt-pricing-it-2026-12-14` | https://chatgpt.com/it-IT/pricing | 2026-12-14 | ChatGPT pricing, Italian locale (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-opencode-go-2026-12-14` | https://opencode.ai/go | 2026-12-14 | OpenCode Go plan page (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-opencode-go-docs-2026-12-14` | https://opencode.ai/docs/console/go | 2026-12-14 | OpenCode Go console documentation (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-commandcode-pricing-2026-12-14` | https://commandcode.ai/pricing | 2026-12-14 | CommandCode pricing (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-commandcode-provider-docs-2026-12-14` | https://commandcode.ai/docs/provider | 2026-12-14 | CommandCode provider documentation (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-commandcode-usage-limits-2026-12-14` | https://commandcode.ai/docs/resources/usage-limits | 2026-12-14 | CommandCode usage limits (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-zai-devpack-overview-2026-12-14` | https://docs.z.ai/devpack/overview | 2026-12-14 | Z.AI GLM Coding Plan devpack overview (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-zai-subscribe-2026-12-14` | https://z.ai/subscribe | 2026-12-14 | Z.AI subscription page (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi02-kimi-membership-pricing-2026-12-14` | https://kimi.ai/membership/pricing | 2026-12-14 | Kimi membership pricing (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-kimi-code-membership-2026-12-14` | https://kimi.com/code/docs/en/kimi-code/membership | 2026-12-14 | Kimi Code membership documentation (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-minimax-mplan-intro-2026-12-14` | https://platform.minimax.io/docs/m-plan/intro | 2026-12-14 | MiniMax M-Plan introduction documentation (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-minimax-m-plan-2026-12-14` | https://minimax.io/m-plan | 2026-12-14 | MiniMax M-Plan page (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-github-copilot-plans-2026-12-14` | https://github.com/features/copilot/plans | 2026-12-14 | Muse plans (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim; bullet-to-URL attribution inferred from mi02 source list |
| `mi02-cursor-pricing-2026-12-14` | https://cursor.com/pricing | 2026-12-14 | Cursor pricing (MI-02 wave-1) | direct-http status200 (MI-R02 re-verification) | medium; URL existence re-verified, per-figure support from mi02 wave-1 retrieval not re-proven claim-by-claim |
| `mi08-artificial-analysis-2026-12-14` | https://artificialanalysis.ai/models | 2026-12-14 | AA scores and speed observations | publisher pages retrieved | high for publisher data; not local inference |
| `mi08-terminal-bench-2026-12-14` | https://www.tbench.ai/leaderboard | 2026-12-14 | Terminal-Bench 4.1 rows | leaderboard retrieved | medium; harness/context details incomplete |
| `mi08-livebench-2026-12-14` | https://livebench.ai/ | 2026-12-14 | LiveBench 2.0 rows | BrowserOS render retrieved | medium; effort/harness details incomplete |
| `mi08-swebench-2026-12-14` | https://www.swebench.com/ | 2026-12-14 | SWE-bench variant evidence | publisher pages retrieved | medium; current headline rows absent |
| `mi08-epoch-2026-12-14` | https://epoch.ai/eci | 2026-12-14 | Epoch Capabilities Index rows | page and CSV retrieved | high for composite values |
| `mi08-arena-2026-12-14` | https://arena.ai/leaderboard | 2026-12-14 | Agent Arena rows | BrowserOS render retrieved; HTTP bot check | medium; preference outcome, not task success |
| `mi08-vals-2026-12-14` | https://www.vals.ai/benchmarks/vals_index | 2026-12-14 | Vals Index rows | publisher page retrieved | high for publisher values |

Catalog evidence still does not prove that a route is entitled, inferable, or quota-available from this host. Unknowns remain explicit in the canonical owners.
