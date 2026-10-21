# CLIProxyAPI live model-fit probe (2026-10-22)

Generated: `2026-10-21T22:17:22.235Z`

## Scope

One sequential smoke request per current CLIProxyAPI model through the local OpenAI-compatible gateway. Prompt: `Return exactly OK.`; `max_tokens=16`; no response text was persisted. This measures reachability, latency, and provider-reported usage only. It is not a correctness, coding-quality, or benchmark-leaderboard result.

## Runtime refresh

- CLIProxyAPI image: `sha256:ab8dda4113ecb5b42986b7cd2bbad89e330ad33c0fa0185c2434654375055b20` (created 2026-10-21T15:08:18Z).
- Keeper image: `sha256:81907edb9027001d8432d7e720f28ea43f36a9dd5d9fc9db7f83280e62328a28`, version `2.0.0`, revision `fc8cbde9`.
- Both containers are running; Keeper health is `healthy`. Gateway root and Keeper health returned HTTP 200; unauthenticated gateway `/v1/models` returned HTTP 401.
- After refresh, Keeper logged `subscribe_connected` and one-message backfill.

## Results

15/16 models returned HTTP 200.

| Model | Result | Latency ms | Prompt tokens | Completion tokens | Total tokens | Reasoning tokens | Context / max output | Catalog thinking | Cost |
|---|---:|---:|---:|---:|---:|---:|---|:---:|---|
| `claude-opus-4-6-thinking` | OK (200) | 2378 | 11 | 4 | 15 | - | 200K / 64K | no | UNKNOWN |
| `claude-sonnet-4-6` | OK (200) | 1506 | 11 | 5 | 16 | - | 200K / 64K | no | UNKNOWN |
| `gemini-3-flash` | OK (200) | 1092 | 5 | 1 | 6 | - | 1.0M / 65.5K | yes | UNKNOWN |
| `gemini-3.1-flash-image` | OK (200) | 1306 | 5 | 1 | 6 | - | 500K / 16.4K | yes | UNKNOWN |
| `gemini-3.1-flash-lite` | OK (200) | 1115 | 5 | 1 | 6 | - | 1.0M / 65.5K | yes | UNKNOWN |
| `gemini-3.5-flash-lite` | OK (200) | 1143 | 5 | 1 | 6 | - | 1.0M / 65.5K | yes | UNKNOWN |
| `gemini-3.8-flash-high` | OK (200) | 2785 | 5 | 70 | 75 | 69 | 1.0M / 65.5K | yes | UNKNOWN |
| `gpt-5.5` | ERROR (400) | 2 | - | - | - | - | 272K / 128K | yes | UNKNOWN |
| `gpt-5.6-luna` | OK (200) | 1387 | 306 | 5 | 311 | 0 | 272K / 128K | yes | UNKNOWN |
| `gpt-5.6-sol` | OK (200) | 1444 | 306 | 5 | 311 | 0 | 272K / 128K | yes | UNKNOWN |
| `gpt-5.6-terra` | OK (200) | 1503 | 306 | 5 | 311 | 0 | 272K / 128K | yes | UNKNOWN |
| `gpt-6-astra` | OK (200) | 3206 | 306 | 5 | 311 | 0 | 272K / 128K | yes | UNKNOWN |
| `gpt-6-luna` | OK (200) | 1350 | 306 | 5 | 311 | 0 | 272K / 128K | yes | UNKNOWN |
| `gpt-6-sol` | OK (200) | 1491 | 306 | 5 | 311 | 0 | 272K / 128K | yes | UNKNOWN |
| `gpt-6.1-sol` | OK (200) | 1820 | 306 | 5 | 311 | 0 | 500K / 128K | yes | UNKNOWN |
| `gpt-oss-120b-medium` | OK (200) | 13813 | 71 | 66 | 137 | - | 114K / 32.8K | yes | UNKNOWN |

Fastest successful route: `gemini-3-flash` at 1092 ms. Slowest: `gpt-oss-120b-medium` at 13813 ms. Reported reasoning tokens: gemini-3.8-flash-high (69).

## Interpretation

- `gemini-3-flash` was the fastest successful route in this smoke sample.
- `gpt-6-luna` and the GPT family returned quickly but reported a gateway/provider prompt footprint of about 306 tokens for this tiny request; this is not a cost estimate.
- `gemini-3.8-flash-high` reported 69 reasoning tokens despite `max_tokens=16`; reasoning usage is provider-controlled.
- `gpt-oss-120b-medium` was slowest and reported 66 completion tokens despite `max_tokens=16`; treat it as unsuitable for latency-sensitive roles until semantics are understood.
- `gpt-5.5` is catalog-visible but not inference-verified: HTTP 400 `model_not_found`, "unknown provider for model gpt-5.5". Do not route to it.
- Cost and quota remain UNKNOWN. The gateway did not expose a billing boundary, reset window, or remaining allowance in this run; usage tokens are measurements, not currency.

## Remaining gaps

1. Fix or explicitly retire stale configured routes absent from the current gateway catalog (notably Claude 5.5/Haiku 5.5 and gpt-5.5).
2. Keep image tags pinned by digest before production automation; the stack currently uses mutable `:latest` tags.
3. Add a repeatable authorized probe command to the repository if recurring live measurements are required.
4. Run a separate correctness/quality harness with retained pass/fail assertions; this smoke run intentionally did not retain response text.
