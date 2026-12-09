# Provider index

Canonical registry of providers, subscription tiers, model families, billing boundaries and published quota windows. Machine-readable twin: [`provider-index.json`](provider-index.json). Parameter definitions: [`parameter-index.md`](parameter-index.md). Source registry: [`source-index.md`](source-index.md).

Tier names are normalized families: `go`, `plus`, `pro`, `free`, `api`. They are not exact vendor SKU names. Quota stays `UNKNOWN` for every opaque subscription; API prices are never converted into token quotas.

## Providers

| Provider | Pi route prefixes | Tiers | Model families | Billing boundary | Quota window | Evidence | Confidence |
|---|---|---|---|---|---|---|---|
| `cliproxyapi` | `cliproxyapi/`, `cliproxyapi/go/` | api | GPT-6.x, Gemini 3.5-4.x, Claude 4.6+, DeepSeek, gpt-oss-120b | Upstream credential domain per route | UNKNOWN | cliproxyapi-user-api-docs, cliproxyapi-management-api-docs | high contract, none quota |
| `opencode-go` | `opencode-go/`, `cliproxyapi/go/` | go, plus, free | DeepSeek V4.1 Flash/V4 Pro, GLM-5.3, GPT-6 Luna, Kimi, Qwen, MiniMax, MiMo, free routes | One dollar-metered key | 5h 20% / week 50% / month 100%; free routes UNKNOWN | opencode-go-pricing-and-plans | high, free quota UNKNOWN |
| `opencode-console` | `opencode/` | free, api | Tinsel Alpha Free, flint-40b-free, iceman-free, hy4-flash-free, mimo/deepseek free rows, big-pickle, paid Console models | OpenCode workspace credits, separate from the Go key and from the gateway | Pay-as-you-go per 1M tokens; free models limited-time and region-limited, quota UNKNOWN | opencode-models-api, opencode-console-models | high for catalog, UNKNOWN for free quota |
| `openai-codex` | `openai-codex/`, `cliproxyapi/gpt-` | plus, pro | GPT-6 Luna/Sol/Astra, 6.1/6.2 Sol, 5.6 Luna | Opaque shared ChatGPT/Codex account | Plus 5h + weekly; Pro weekly only; no token numbers | openai-models, openai-pricing | high tier, quota UNVERIFIED |
| `google-antigravity` | `google/`, `cliproxyapi/gemini-` | free, plus, pro | Gemini 3.8 Flash, 4 Argon/Carbon/Hydrogen/Neon | Gateway-managed projectId per account | Free weekly; paid 5h + weekly, work-based | google-gemini-models, google-gemini-pricing | high structure, quota UNVERIFIED |
| `anthropic` | `anthropic/`, `cliproxyapi/claude-` | plus, pro | Fable 5.2, Opus 5.5, Opus 4.6 Thinking, Sonnet 4.6, Haiku 5.5 | Opaque subscription; native OAuth expired locally | 5h + weekly; no token numbers | anthropic-models, anthropic-pricing | high tier, native entitlement unavailable |
| `zhipu-glm` | `cliproxyapi/go/glm-`, `opencode-go/glm-` | plus, pro | GLM-5.3, 5.3-Flash, 5.3-FlashX | GLM plan, GLM API key or OpenCode Go dollar row | UNKNOWN | zai-glm-53-docs, zai-glm-53-flash-docs | high API, medium plan, quota UNKNOWN |
| `deepseek` | `deepseek/`, `opencode-go/deepseek-` | api | DeepSeek V4.1 Flash, V4 Pro | Direct prepaid API or OpenCode Go dollar row | Direct API no monthly cap; peak Mon-Fri 01-04 / 06-10 UTC | deepseek-pricing | high |

## Rules

- Every row cites source ids that exist in `source-index.json`.
- A gateway prefix is a routing declaration, never entitlement, inference or quota proof.
- `UNKNOWN` is a valid value. An empty cell is a defect.
- GLM-5.2 is deprecated; GLM-5.3 is the latest generation to preserve.
- OpenCode routes are intentionally preserved by the current refresh; this index documents them, it does not change them.
- A free Console model can be catalog-listed, key-accepted and still region-blocked. `tinsel-alpha-free` returned HTTP 403 `RegionError` from this host on 2026-12-06 via both the OpenAI-compatible endpoints and the OpenCode CLI, so it is not assignable to any alias or role here.
- `free` in an id is not a price: `hy4-flash`, `muse-spark-1.2-contributor` and `muse-spark-1.3-contributor` are paid. Only `beam-contributor`, `iceman-contributor-free` and `subq-savant-1.4-free` are $0 in the official Go catalog.
- The API surface, protocol per model and price source live in [`opencode-apis.md`](opencode-apis.md); use `GET /console/api/v1/models` for limits and prices and `GET /console/api/v2/usage/export` for observed spend.
