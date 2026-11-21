# Source index - 2026-11-21

One row per consulted source. `verification` describes whether the URL was actually opened; it is not entitlement, inference or quota evidence. Search snippets are never treated as opened sources. The machine-readable recurring registry remains `source-index.json`; this file is the human-readable evidence index requested for this refresh.

| URL | Consulted | Type | Model | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://models.dev/api.json | 2026-11-21 | repo JSON ufficiale | glm-5.2, glm-5.3, mimo-v2.5, mimo-v2.5-pro, mimo-v2.6-flash, mimo-v2.6-pro, deepseek-v4.1-flash | `opencode-go/glm-5.2` and `xiaomi/mimo-v2.5`, `xiaomi/mimo-v2.5-pro` carry `"status":"deprecated"`; canonical ids and prices/limits extracted for the live sync | opened via HTTP 200 (6.8 MB); 27 gateway ids matched | high for deprecation status and metadata, not for CLIProxyAPI entitlement |
| https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | 2026-11-21 | repo JSON ufficiale | glm-5.2, mimo-v2.5, deepseek-v4.1-flash | `scaleway/glm-5.2` has `successor_model: zai/glm-5.3` and `deprecation_date: 2026-11-16`; `aiand/zai-org/glm-5.2` points to `glm-5.3` with `2026-10-27` | opened via HTTP 200 (5.1 MB) | high for successor mapping, not for gateway entitlement |
| https://opencode.ai/inference/go/v1/models | 2026-11-21 | repo JSON ufficiale | glm-5.2, glm-5.3, mimo-v2.5, mimo-v2.6-flash, mimo-v2.6-pro | Current Go catalog of 31 ids contains GLM-5.3, MiMo V2.6 Flash/Pro, no GLM-5.2 and no MiMo V2.5 ids | opened via HTTP 200 (42 KB) | high for current catalog membership |
| https://docs.opencode.ai/docs/go/ | 2026-11-21 | account ufficiale | GLM-5.3, GLM-5.3-Flash, MiMo-V2.6-Pro, MiMo-V2.6-Flash, DeepSeek V4.1 | Official Go plan page lists GLM-5.3, GLM-5.3-Flash and MiMo V2.6 models, and no GLM-5.2 or MiMo V2.5 row; GLM-5.3 has elevated usage limits through 2026-11-22 | opened via HTTP 200 after redirect | high for current availability; absence is not a formal deprecation notice |
| https://mimo.mi.com/docs/en-US/updates/deprecate | 2026-11-21 | account ufficiale | mimo-v2.5, mimo-v2.5-pro, mimo-v2.6-flash, mimo-v2.6-pro | "Deprecated model on 2026.10.21"; mimo-v2.5-pro replaced by mimo-v2.6-pro, mimo-v2.5 by mimo-v2.6-flash, at 10:00 October 21 2026 UTC+8 | opened via HTTP 200, exact table read | high |
| https://mimo.mi.com/deprecate | 2026-11-21 | account ufficiale | mimo-v2.6-pro | Official MiMo home page advertises the V2.6 series and flagship mimo-v2.6-pro | opened via HTTP 200 | high |
| https://arena.ai/leaderboard/chat/text?license=open-source | 2026-11-21 | LLM Arena | NOT OPENED: no claim used | The page returned a bot challenge; no Arena score is used as evidence in this index | HTTP 403 via HTTP client and Firecrawl; NOT OPENED | UNCONFIRMED, excluded |
| https://www.reddit.com/r/opencode/comments/1vo9j8l/opencode_go_15_is_now_the_standard/ | 2026-11-21 | Reddit | NOT READ: no claim used | Only title/metadata was returned; the comment body was blocked and is not used as evidence | Firecrawl metadata only, direct client HTTP 403; BODY NOT READ | UNCONFIRMED, excluded |
| https://artificialanalysis.ai/models | 2026-10-31 | benchmark | deepseek-v4.1-flash, gpt-6-luna, gpt-6-sol | Decode speed, TTFT and benchmark scores used by `references/comparison-canon.md` | previously opened and recorded in the canon research log; not re-read today | medium, dated |
| https://llmbenchmark.ai | 2026-11-19 | benchmark | gpt-5.6-sol, gpt-6.2-sol, deepseek-v4.1-flash | Default Overall/Vibe Coding comparison page; no effort filter available | opened via HTTP 200 during this task; values already recorded in `references/model-observations.json` | low for ranking, no effort control |
| https://platform.claude.com/docs/en/models/overview | 2026-11-21 | account ufficiale | Claude Sonnet 4.6, Claude Opus 4.6 Thinking | Official Claude model overview; gateway Claude routes remain a separate entitlement question | opened via HTTP 200 | high for documentation, none for local quota |
| https://api-docs.deepseek.com/ | 2026-11-21 | account ufficiale | deepseek-v4.1-flash, deepseek-v4-pro | Official DeepSeek API documentation | opened via HTTP 200 | high for documentation |
| https://developers.openai.com/api/docs/models | 2026-11-21 | account ufficiale | gpt-6-luna, gpt-6-sol, gpt-6.2-sol | Official OpenAI API model list | opened via HTTP 200 | high for documentation |
| https://ai.google.dev/gemini-api/docs/models | 2026-11-21 | account ufficiale | gemini-3.5-flash-lite, gemini-3.8-flash | Official Gemini model list; does not prove Antigravity account entitlement | opened via HTTP 200 after redirect | high for documentation |
| X official accounts (@opencode, @XiaomiMiMo, @AnthropicAI, @OpenAI, @GoogleDeepMind) | 2026-11-21 | X | NOT OPENED: no claim used | No official X post was opened; no X-derived claim is used as evidence | search executed only; NOT OPENED | UNCONFIRMED, excluded |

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
- Benchmark operators: `https://artificialanalysis.ai/leaderboards/models`, `https://www.tbench.ai/leaderboard`, `https://llmbenchmark.ai`.
- Local measurement: `references/benchmarks/2026-11-21/` raw and summary files, with the fixed rules in `matching-types.md`.
- Community channels (Reddit/X) remain low-confidence inputs and never override the official and measured sources above.

## Open items

- LLM Arena and Reddit bodies could not be opened with the available anonymous clients; their rows stay low-confidence and are not used to justify a route.
- No official X post was opened; X remains listed as a channel with UNCONFIRMED status rather than fabricated evidence.
- Public JSON catalogs still contain retired ids, but now mark the relevant GLM and MiMo rows `deprecated` and point to successors. Runtime 410 and the vendor pages agree; catalog rows establish metadata, not CLIProxyAPI entitlement.
- Effort-suffixed gateway ids such as `gemini-3.8-flash-high` and `gpt-oss-120b-medium` are not standalone public model ids. The underlying model ids exist with those effort values, so the gateway suffixes stay UNCONFIRMED as external model identities.
- No LLM Arena or Artificial Analysis page supplied an exact-ID benchmark claim for the selected catalog additions; no benchmark superiority is asserted for them.
