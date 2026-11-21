# Source index - 2026-11-21

One row per consulted source. `verification` describes whether the URL was actually opened; it is not entitlement, inference or quota evidence. Search snippets are never treated as opened sources. The machine-readable recurring registry remains `source-index.json`; this file is the human-readable evidence index requested for this refresh.

| URL | Consulted | Type | Model | Exact claim | Verification | Confidence |
|---|---|---|---|---|---|---|
| https://models.dev/api.json | 2026-11-21 | repo JSON ufficiale | glm-5.2, glm-5.3, mimo-v2.5, mimo-v2.6-flash, mimo-v2.6-pro, deepseek-v4.1-flash | Catalog still lists glm-5.2 and mimo-v2.5 alongside their successors; prices and limits extracted for the live sync | opened via HTTP 200 (6.8 MB); 27 gateway ids matched | high for catalog metadata, not for deprecation |
| https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json | 2026-11-21 | repo JSON ufficiale | glm-5.2, mimo-v2.5, deepseek-v4.1-flash | Price/context map still contains the retired ids | opened via HTTP 200 (5.1 MB) | high for price map, not for retirement |
| https://docs.opencode.ai/docs/go/ | 2026-11-21 | account ufficiale | GLM-5.3, GLM-5.3-Flash, MiMo-V2.6-Pro, MiMo-V2.6-Flash, DeepSeek V4.1 | Official Go plan page lists GLM-5.3, GLM-5.3-Flash and MiMo V2.6 models, and no GLM-5.2 or MiMo V2.5 row; GLM-5.3 has elevated usage limits through 2026-11-22 | opened via HTTP 200 after redirect | high for current availability; absence is not a formal deprecation notice |
| https://mimo.mi.com/docs/en-US/updates/deprecate | 2026-11-21 | account ufficiale | mimo-v2.5, mimo-v2.5-pro, mimo-v2.6-flash, mimo-v2.6-pro | "Deprecated model on 2026.10.21"; mimo-v2.5-pro replaced by mimo-v2.6-pro, mimo-v2.5 by mimo-v2.6-flash, at 10:00 October 21 2026 UTC+8 | opened via HTTP 200, exact table read | high |
| https://mimo.mi.com/deprecate | 2026-11-21 | account ufficiale | mimo-v2.6-pro | Official MiMo home page advertises the V2.6 series and flagship mimo-v2.6-pro | opened via HTTP 200 | high |
| https://arena.ai/leaderboard/chat/text?license=open-source | 2026-11-21 | LLM Arena | GLM-5.3, GLM-5.3-Flash, MiMo-V2.6-Pro, MiMo-V2.6-Flash | Search result reports Arena entries and Elo values for the successors; the page itself returned a bot challenge | HTTP 403 via HTTP client and Firecrawl; search snippet only | low, UNCONFIRMED |
| https://www.reddit.com/r/opencode/comments/1vo9j8l/opencode_go_15_is_now_the_standard/ | 2026-11-21 | Reddit | GLM-5.2, GLM-5.3 | Community reports of GLM-5.2 model-list errors and GLM-5.3 being added to Go | Firecrawl obtained metadata/title with JS challenge; direct client HTTP 403; body not read | low, anecdotal |
| https://artificialanalysis.ai/models | 2026-10-31 | benchmark | deepseek-v4.1-flash, gpt-6-luna, gpt-6-sol | Decode speed, TTFT and benchmark scores used by `references/comparison-canon.md` | previously opened and recorded in the canon research log; not re-read today | medium, dated |
| https://platform.claude.com/docs/en/models/overview | 2026-11-21 | account ufficiale | Claude Sonnet 4.6, Claude Opus 4.6 Thinking | Official Claude model overview; gateway Claude routes remain a separate entitlement question | opened via HTTP 200 | high for documentation, none for local quota |
| https://api-docs.deepseek.com/ | 2026-11-21 | account ufficiale | deepseek-v4.1-flash, deepseek-v4-pro | Official DeepSeek API documentation | opened via HTTP 200 | high for documentation |
| https://developers.openai.com/api/docs/models | 2026-11-21 | account ufficiale | gpt-6-luna, gpt-6-sol, gpt-6.2-sol | Official OpenAI API model list | opened via HTTP 200 | high for documentation |
| https://ai.google.dev/gemini-api/docs/models | 2026-11-21 | account ufficiale | gemini-3.5-flash-lite, gemini-3.8-flash | Official Gemini model list; does not prove Antigravity account entitlement | opened via HTTP 200 after redirect | high for documentation |
| X official accounts (@opencode, @XiaomiMiMo, @AnthropicAI, @OpenAI, @GoogleDeepMind) | 2026-11-21 | X | model announcements and deprecation notices | Targeted X searches returned no directly openable official post URL for the GLM deprecation; other results pointed back to vendor docs | search executed, no X post opened | low, UNCONFIRMED |

## Deprecation and replacement verdicts

| Model | Local runtime evidence | Independent source 1 | Independent source 2 | Verdict |
|---|---|---|---|---|
| `opencode-go/glm-5.2` | HTTP 410 `ModelDeprecated`, body says use `glm-5.3` (mass probe 2026-11-21) | OpenCode Go page lists GLM-5.3/GLM-5.3-Flash and omits GLM-5.2 | Reddit community reports GLM-5.2 list errors | CONFIRMED at runtime; no formal vendor deprecation notice found. Replace with `glm-5.3`. |
| `opencode-go/mimo-v2.5` | HTTP 410 `ModelDeprecated` | Xiaomi official deprecation table names it retired on 2026-10-21 | Xiaomi home page advertises V2.6 replacement | CONFIRMED. Replace with `mimo-v2.6-flash`. |
| `opencode-go/mimo-v2.5-pro` | HTTP 410 `ModelDeprecated` | Xiaomi official deprecation table names it retired on 2026-10-21 | Xiaomi home page advertises mimo-v2.6-pro | CONFIRMED. Replace with `mimo-v2.6-pro`. |
| `glm-5.3`, `glm-5.3-flash`, `mimo-v2.6-flash`, `mimo-v2.6-pro` | all answered the bounded probe | OpenCode Go page lists them | Xiaomi official page for MiMo V2.6; models.dev JSON for GLM rows | CONFIRMED as current catalog models |
| `gpt-6-chat-thinking`, `codex-auto-review`, `gemini-3.8-flash-tiered` | present in live gateway catalog; Gemini route returned 429/403 | no second opened source for the first two; Google docs do not carry the gateway suffix | none | UNCONFIRMED as public model identities; gateway-local aliases only |

## Open items

- LLM Arena and Reddit bodies could not be opened with the available anonymous clients; their rows stay low-confidence and are not used to justify a route.
- No official X post was opened; X remains listed as a channel with UNCONFIRMED status rather than fabricated evidence.
- Public JSON catalogs still list retired ids. Runtime 410 and the vendor pages take precedence for routing, while the catalog rows remain historical evidence of metadata availability.
