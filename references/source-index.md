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
| https://pi.dev/models/opencode-go/hy4-flash-free | 2026-11-22 | route catalog | hy4-flash-free | 1,048,576 context, 65,536 output, off/high effort, $0 route | HTTP 200 | medium; route claim only |
| https://pi.dev/models/opencode-go/beam-free | 2026-11-22 | route catalog | beam-free | 1,048,576 context, 131,072 output, max/xhigh/high/medium/low, $0 route | HTTP 200 | high for route limits |
| https://aistudio.google.com/docs/models/gemini-4-argon | 2026-11-22 | official docs | gemini-4-argon | 1,048,576 unified context, 65,536 streaming output, low/medium/high | HTTP 200 | high |
| https://aistudio.google.com/docs/pricing | 2026-11-22 | official pricing | gemini-4-argon | $2/$10 until 2026-11-30, then $4/$20 | HTTP 200 | high; time-bound |
| https://aistudio.google.com/docs/thinking | 2026-11-22 | official docs | gemini-4-argon | Thinking/effort contract | HTTP 200 | high |
| https://x.com/opencode/status/2124265178267005017 | 2026-11-22 | X weak social | glm-5.3, deepseek-v4.1-flash | Promotional claim: both models 60% off | BrowserOS read; anonymous Firecrawl blocked | low, WEAK social only |
| https://x.com/opencode/status/2123106127030210786 | 2026-11-22 | X weak social | hy4-flash-free | Promotional claim: free exclusively on OpenCode for 10 days | BrowserOS read; anonymous Firecrawl blocked | low, WEAK social only |
| https://www.reddit.com/r/opencode/comments/1vo9j8l/opencode_go_15_is_now_the_standard/ | 2026-11-22 | Reddit weak social | NOT READ | Title only; body behind JS challenge | metadata only, BODY NOT READ | excluded |

`references/model-observations.json` was intentionally left unchanged: its schema stores Artificial Analysis throughput/index observations, and this pass produced no value that fits those fields without inventing a mapping.
