# OpenCode API map

What OpenCode actually exposes, which billing domain pays for each surface, and which endpoint is the evidence source for a given claim. Read this before recommending an `opencode/…`, `opencode-go/…` or `cliproxyapi/go/…` route, and before reporting a price, a limit or a quota.

Machine-readable twin: [`opencode-api/2026-12-06-catalog.derived.json`](opencode-api/2026-12-06-catalog.derived.json) (derived summary; the raw vendor snapshot stays local and gitignored, its sha256 is in `derivedFrom`). Source registry ids: `opencode-models-api`, `opencode-console-api`, `opencode-console-api-models`, `opencode-console-api-inference`, `opencode-console-api-batches`, `opencode-console-api-providers`, `opencode-console-api-usage-export`, `opencode-console-budgets`, `opencode-console-billing`, `opencode-console-providers`, `opencode-console-websearch`, `opencode-harness-pi`.

Official pages ship as Markdown at the same path with a `.md` suffix (`https://opencode.ai/docs/console/api/models.md`), which is the cheapest reliable read.

## Billing domains

One route, one payer. The prefix is evidence of the payer, not decoration.

| Route prefix | Domain | Pays from | Notes |
|---|---|---|---|
| `opencode/…` | OpenCode Models | Workspace credits, pay-as-you-go | 80 models in the 2026-12-06 snapshot; free rows exist and are temporary |
| `opencode-go/…` | Go subscription | Go or Go Plus monthly dollar allowance | 37 models, 3 of them $0 |
| `opencode-go/…` via `cliproxyapi/go/…` | Same Go key | Same Go allowance | Gateway adds 8 ids the Pi catalog omits, but loses real limits and all prices |
| `cliproxyapi/…` (native blocks) | Upstream provider account | Codex, Antigravity, Anthropic, or the gateway key | Not OpenCode at all; do not merge with the rows above |
| `opencode/…` custom connection | The workspace's own provider key | Your provider invoice | Reached through `/inference/custom/<connection_id>`, not the shared catalog |

The gateway's `opencode-go` block is an `openai-compatibility` entry pinned to `https://opencode.ai/inference/go/openai/v1`, with an explicit model allowlist. Since 2026-12-07 (gateway stack `cffa73e`) 37 of 38 `go/*` routes declare the real `max-context-length`, which `/v1/models?client_version=pi` reports as the context window; the block still has no output-token field, so the output ceiling stays at the 16384 default and gateway rows carry no prices. For a price decision, read the direct `opencode-go/*` route or this file, never the gateway row.

## Model list endpoints

Three endpoints, three different proofs. Pick by the question.

| Endpoint | Auth | Returns | Proves |
|---|---|---|---|
| `GET https://opencode.ai/inference/v1/models` | optional key | 110 public OpenCode Models with limits, costs, modalities, and the per-model API protocol | Public catalog membership only |
| `GET https://opencode.ai/inference/go/v1/models` | optional key | The Go catalog in the same shape | Go catalog membership only |
| `GET https://opencode.ai/console/api/v1/models` | key required | Every provider and model the caller can use, workspace edits applied, with `limit`, `cost`, and `capabilities` | Workspace scope, official limits and official USD prices |

`/console/api/v1/models` is the authoritative price and limit source for OpenCode routes. Its `cost` fields are US dollars per 1M tokens: `text.input.price`, `text.input.cache.read`, `text.input.cache.write`, `text.output.price`, plus `cost.multipliers` for time or batch conditions. `0` means free. Missing cache fields mean the model has no cache price.

Provider ids returned there: `opencode` (credits), `opencode-go` (subscription, present only with Go), and `console-<slug>` for each workspace connection such as `console-openai` or `console-aws-bedrock`.

## Inference protocols

One base host, protocol per model family. The catalog's `api` block names the protocol for each model, so never guess it from the model name.

| Protocol | Path | SDK |
|---|---|---|
| OpenAI Chat Completions | `/inference/openai/v1/chat/completions` | `@ai-sdk/openai-compatible` |
| OpenAI Responses | `/inference/openai/v1/responses` | `@ai-sdk/openai` |
| Anthropic Messages | `/inference/anthropic/v1/messages` | `@ai-sdk/anthropic` |
| Google Generative AI | `/inference/google/v1beta/models/<model>:generateContent` | `@ai-sdk/google` |
| Google interactions | `/inference/google/v1beta/...` | `@ai-sdk/google` |
| System One (decisions) | `/inference/systemone/v1/systemone` | `@ai-sdk/typesafe-ai` |
| OpenAI Decisions | `/inference/openai/v1/decisions` | `@ai-sdk/openai` |
| OpenAI Embeddings | `/inference/openai/v1/embeddings` | `@ai-sdk/openai-compatible`, `@ai-sdk/openai` |
| Transcriptions | `/inference/openai/v1/...` | `@ai-sdk/openai` |
| Images | `/inference/openai/v1/...`, `/inference/google/v1beta/...`, `/inference/xai/v1/...` | provider SDK |
| Videos | `/inference/xai/v1/...`, `/inference/google/v1beta/...` | provider SDK |
| Live | `/inference/openai/v1/...` | n/a |
| Mistral models | `/inference/openai/v1/chat/completions` | `@ai-sdk/mistral` |
| Go (every Go model) | `/inference/go/openai/v1/chat/completions` | OpenAI-compatible |

Distribution in the 2026-12-06 public catalog: 36 `responses`, 20 `chat-completions`, 18 `messages`, 10 `generate-content`, 10 `embeddings`, 9 `interactions`, 5 `systemone`, 2 `live`, 2 `videos`, 2 `transcriptions`, 2 `images`-via-openai, 1 `images`-via-google, 1 `images`-via-xai, 1 `videos`-via-google. A route whose protocol does not support tools cannot serve an agent role, whatever the model's context window says.

Billing fields returned on each inference response: `cost` (charged to the balance, `0` for free and for Go within limits), `opencode.billing_source` (`free`, `balance`, `go`, `go-plus`, `byok`), and `opencode.list_cost` (the list price including peak hours and long-context pricing). These are per-request runtime evidence, not a substitute for the plan window.

## Batch API

| Method | Path |
|---|---|
| `POST` | `/inference/v1/batches` |
| `GET` | `/inference/v1/batches/{id}` |
| `GET` | `/inference/v1/batches/{id}/results` |
| `GET` | `/inference/v1/batches` |
| `POST` | `/inference/v1/batches/{id}/cancel` |
| `DELETE` | `/inference/v1/batches/{id}` |

`endpoint` must be one of `/v1/messages`, `/v1/chat/completions`, `/v1/responses`, `/v1/embeddings`. Service account keys are the intended caller. Useful for SkillOpt and backfill work that should not compete with interactive roles for the 5-hour window.

## Usage export API

```
GET https://opencode.ai/console/api/v2/usage/export?range=30d
```

Returns CSV, one row per UTC day, with `provider`, `model`, `requests`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_5m_tokens`, `cache_write_1h_tokens`, `cost_micro_cents`, and `cost_usd`. Verified 2026-12-06 with the Go key: HTTP 200, 16 KB payload, real rows.

This is the only machine-readable source of **observed** OpenCode spend per model and day. `node scripts/usage.mjs` reads local Pi session logs and infers API-equivalent cost; this endpoint reports what was actually charged. Use it to compare a plan window against real consumption instead of estimating. Ids in the CSV are the provider's model ids, without the `go/` gateway prefix.

## Budgets, billing, web search

| Surface | What it gives | Evidence value |
|---|---|---|
| Budgets | Workspace, member, and service-account budget levels with reset windows | The published ceiling, not the remaining allowance |
| Billing | Credits, auto-recharge, balance, invoices, tax forms, invoiced billing | Balance and payment state only |
| Hosted web search | Workspace-wide search, $0.01 per successful search, charged to the balance | A separate spend line, not a model price |

## Console providers (BYOK)

A workspace can connect its own upstream account and get `console-<slug>` providers back through the same catalog and inference paths.

- Cloud connections: Azure, AWS Bedrock, Google Vertex AI, Cloudflare AI Gateway, Databricks.
- Custom connection fields: Base URL, Format (Chat Completions, Responses, Anthropic Compatible, Google Generative AI), Auth mode (Bearer, API key header, custom header), Credential.
- Endpoint: `https://opencode.ai/inference/custom/<connection_id>` followed by the protocol path, for example `/chat/completions`, `/responses`, `/messages`, or `/models/<model>:generateContent`.

A BYOK connection makes the model's `opencode.billing_source` `byok` and the response `cost` an estimate of what your provider charges. It does not move the route into the OpenCode Go allowance.

## Harnesses and Console MCP

Official harness pages: Pi, Claude Code, Codex, Hermes, OpenClaw, Raycast, plus a Console CLI that writes the workspace's policies, MCP servers, skills and instructions with one command per harness.

- Pi: providers `opencode` and `opencode-go`, key from `OPENCODE_API_KEY` or `/login opencode`, `pi update --models` when a new Console model is missing, MCP server `https://opencode.ai/console/mcp` added with `pi mcp add`.
- Claude Code and Codex: the same MCP endpoint added with their own `mcp add` command.

Two operational consequences:

1. `pi update --models` is the missing step when the Pi catalog lags the Console catalog. The gateway route does not make Pi aware of a new model id.
2. The Console MCP server is the supported way to let a Pi session read workspace state; it is not a model route.

## Free models and region blocks

Official Pi harness page, verbatim: free-tier chat models require OpenCode and return HTTP `403` from Pi. Measured on 2026-12-06: `opencode/tinsel-alpha-free` returned HTTP `403 RegionError: This model is not available in your country` from the OpenAI-compatible endpoints and from the OpenCode CLI itself, so on this host the block is regional on top of the harness rule.

Rules that follow:

- Never assign a free Console model to an alias or role without a successful local probe. `$0` is a price, not availability.
- `free` in a model id is not a price. In the 2026-12-06 Go snapshot only `beam-contributor`, `iceman-contributor-free` and `subq-savant-1.4-free` are $0; `hy4-flash`, `muse-spark-1.2-contributor` and `muse-spark-1.3-contributor` are paid.
- `go/beam-free` was removed from the gateway in the same 2026-12-07 stack change (`cffa73e`) after answering HTTP `410 ModelDeprecated`; its replacement is `beam-contributor`. Prefer `beam-contributor`.

## Refreshing the snapshot

Authenticated, so read the key from the environment and never echo it:

```bash
curl --fail-with-body --max-time 30 \
  -H "Authorization: Bearer $OPENCODE_API_KEY" \
  https://opencode.ai/console/api/v1/models \
  | jq '{providers: (.providers | map_values({modelCount: (.models | length)}))}'
```

Re-derive `opencode-api/<date>-catalog.derived.json` only when the prices are needed as evidence: fetch the raw payload to the local, gitignored `opencode-api/<date>-catalog.json`, then reduce it to the derived fields with its sha256 in `derivedFrom` (see `opencode-api/README.md`). The derived file is a dated snapshot and is never rewritten in place.

The Pi overlay is derived from that snapshot, never retyped:
`node scripts/opencode-overlay.mjs` writes `opencode-api/<date>-models-overlay.json`, and
`node scripts/opencode-overlay.mjs --check` fails if any number stops tracing to a snapshot `cost` or `limit` row. The overlay covers the direct `opencode-go` routes, the `cliproxyapi/go/*` gateway routes with their real limits, and the `opencode` Console catalog. It is a proposal: writing Pi's live `models.json` is a gateway-stack change with a dated backup, and this repository does not perform it.

## Open items

Evidence for every row below is in [`opencode-api/2026-12-07-probes.md`](opencode-api/2026-12-07-probes.md).

- **Closed, not exposed**: remaining Go allowance inside a live 5-hour window. `range=5h` and `range=1d` both return 400, there is no budgets endpoint (404), and budgets reset monthly in the UI. Record the headroom as `UNKNOWN`; only per-UTC-day spend is machine-readable.
- **Closed, reproduced**: `tinsel-alpha-free` returns HTTP 403 `RegionError` from this host; the block is geographical and upstream.
- **Open**: the per-model `go.monthly_usage` and `go.limited_regions` block is documented but absent from the measured response, so the plan ceiling per Go model is not machine-readable on this workspace.
- **Closed**: the gateway row context limits were fixed on 2026-12-07 (`cffa73e`): 37 of 38 `go/*` routes declare the real `max-context-length`. The output ceiling stays at the 16384 default because the block has no output-token field.
- **Open**: free-model eligibility per harness is documented by OpenCode but not machine-checkable; every free route needs a probe.
