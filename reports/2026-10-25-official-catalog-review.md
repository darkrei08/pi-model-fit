# Official model catalog review

Date: 2026-10-25

## Evidence boundary

This report refreshes catalog and configuration evidence only. It does not prove provider entitlement, successful inference, effort support, latency, or quota. Credentials and authentication files were not copied or recorded.

## Runtime preflight

Command:

```text
node scripts/preflight.mjs --refresh --strict
```

Result: `model preflight: ok; models=71; ready-groups=7; cache=refreshed`.

The snapshot source is `pi --list-models`, with `catalogVisibilityOnly: true`.

| Provider | Pi-listed models | Preflight state | Interpretation |
| --- | ---: | --- | --- |
| `anthropic` | 17 | reachable | Catalog-visible only |
| `cliproxyapi` | 16 | reachable | Catalog-visible; configured flag false |
| `google-antigravity` | 0 | unavailable | No models exposed |
| `openai-codex` | 7 | reachable | Catalog-visible only |
| `opencode-go` | 31 | reachable | Catalog-visible; free/paid entitlement unknown |
| `openrouter` | 0 | unavailable | No models exposed |

Catalog-derived HA selections remain:

| Group | Selected route | Ordered fallbacks |
| --- | --- | --- |
| `development` | `cliproxyapi/claude-sonnet-4-6:off` | `cliproxyapi/gpt-6-luna:high`, `cliproxyapi/gpt-6-sol:medium`, `cliproxyapi/gpt-6-astra:medium` |
| `scout` | `cliproxyapi/gemini-3.8-flash-high:medium` | `cliproxyapi/gpt-6-luna:medium` |
| `fast` | `cliproxyapi/claude-sonnet-4-6:off` | `cliproxyapi/gemini-3.8-flash-high:medium` |
| `research` | `cliproxyapi/gpt-5.6-luna:xhigh` | `cliproxyapi/gpt-6-luna:xhigh`, `cliproxyapi/gemini-3.8-flash-high:high` |
| `summary` | `cliproxyapi/gemini-3.5-flash-lite:low` | `cliproxyapi/gemini-3.1-flash-lite:low` |
| `testing` | `cliproxyapi/gpt-5.6-luna:high` | `cliproxyapi/gpt-6-luna:high`, `cliproxyapi/gemini-3.8-flash-high:high` |
| `reviewer` | `cliproxyapi/claude-opus-4-6-thinking:off` | `cliproxyapi/gpt-6-luna:high`, `cliproxyapi/gemini-3.8-flash-high:high` |

No active role alias was changed from this snapshot.

## Official source cross-checks

- Pi model selection and catalog overlays: https://pi.dev/docs/latest/models
- CLIProxyAPI installation and local OpenAI-compatible gateway: https://help.router-for.me/introduction/quick-start.html
- Public provider/model metadata: https://models.dev/api.json
- LiteLLM metadata source consumed by `scripts/sources.mjs`: https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json
- PiWorkflow release history and 6.3.0 migration notes: https://github.com/vekexasia/pi-extensible-workflows/blob/main/CHANGELOG.md

Pi's official documentation states that catalog visibility and model picker availability still depend on usable authentication, while the local preflight intentionally reports catalog evidence separately. CLIProxyAPI's documented gateway is local and OpenAI-compatible; its `/v1/models` output is the correct source for gateway-exposed OpenCode Go models when the service is running. A listed `opencode-go` model is not proof that it is free, entitled, or inferable.

## Decision

Keep the current PiWorkflow role aliases and GGA route unchanged. Do not promote future or public-catalog-only model IDs into defaults. A later matrix promotion requires a redacted gateway probe plus per-route inference and effort evidence.
