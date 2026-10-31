# Plan, Allowance and Effort Matrix

Which subscription pays for a route, what ceiling that subscription publishes, and which effort level to spend there. Evidence date: **2026-10-31**. Machine-readable copy: [`plan-allowances.json`](plan-allowances.json). Route attribution and floor checks: `node scripts/quota.mjs --table`.

## 1. The four billing domains on this host

| Domain | Serves | Kind | Published ceiling | Local accounts | Failure shape |
|---|---|---|---|---|---|
| `opencode-go` | native `opencode-go/*`, gateway prefix `go/*` | **dollar-metered** | per-model monthly USD, 5h = 20 %, week = 50 %, month = 100 % | 1 API key | a model refuses; other models keep their own allowance |
| `openai-codex` | `openai-codex/*`, `cliproxyapi/gpt-*` | opaque | 5-hour **and** weekly limit, no token number | 1 account | one burst starves every gpt route at once |
| `google-antigravity` | `cliproxyapi/gemini-*` (and Claude when healthy) | opaque | weekly (free tier), 5-hour + weekly (AI Pro/Ultra) | 8 accounts | a tripped cap blocks the **whole account**, not one model |
| `anthropic` | `anthropic/*`, `cliproxyapi/claude-*` | opaque | 5-hour session + weekly across all models | dead (OAuth expired) | total unavailability until re-login |

Never treat a domain as one pool. `opencode-go` meters per model: DeepSeek V4.1 Flash carries $100/month while Kimi K3.1 Pro carries $15.

## 2. Published allowances worth knowing (Go plan, $10/month)

| Model | Monthly | 5-hour | Weekly | Est. requests/month | Notes |
|---|---:|---:|---:|---:|---|
| DeepSeek V4.1 Flash | $100 | $20 | $50 | 216,670 | off-peak $0.15/$0.60; peak $0.30/$1.20 |
| DeepSeek V4 Pro | $15 | $3 | $7.50 | 5,200 | same peak windows |
| GPT 6 Luna | $15 | $3 | $7.50 | 21,130 | 1.1M context through Go; burns Go allowance, not Codex |
| GPT 5.6 Luna | $15 | $3 | $7.50 | 10,250 | same family, older generation |
| Kimi K3.1 Pro | $15 | $3 | $7.50 | 735 | $2/$10 per 1M: expensive per point |
| MiniMax M3.1 Flash | $20 | $4 | $10 | 19,380 | cheap fast tier |
| Qwen3.8 Flash | $30 | $6 | $15 | 27,000 | cheap fast tier |
| Claude Haiku 5.5 | $15 | $3 | $7.50 | 19,230 | $0.10/$0.50 under 100K |
| Beam Free | — | — | — | unlimited | promotional, region-limited: never assign a role |

Request counts are the vendor's own estimate at its own assumed request shape (for DeepSeek: 410 input + 71,300 cached + 310 output tokens), not a quota. Quote them as estimates.

**Peak pricing:** DeepSeek V4.1 Flash costs double between 01:00-04:00 and 06:00-10:00 UTC on weekdays. Batch and SkillOpt runs scheduled outside those windows get twice the work from the same allowance.

## 3. Effort policy per domain

Effort is the only dial that moves opaque allowances. Reasoning tokens are billed as output on every provider here.

| Domain | Default effort | Raise to high when | Never |
|---|---|---|---|
| `opencode-go` | `high` for code and test roles (DeepSeek is cheap at high) | a diff keeps failing review | `max` on the $15 models (Kimi, GPT Luna) |
| `openai-codex` | `medium` for the interactive loop | a single contested review, a security call, an architecture decision | `high` on a high-frequency role: it consumes the shared 5-hour window |
| `google-antigravity` | `medium` | research synthesis that genuinely needs it | `high` on batch or high-volume roles: work units, not tokens, trip the account cap |
| `anthropic` | n/a while expired | after re-login, `high` for reviewer only | assume capacity before `pi --auth anthropic` succeeds |

## 4. Route selection order

1. **Publishable ceiling** — prefer the domain that can state its own limit (`opencode-go`) for anything high-frequency.
2. **Output floor** — developer, tests-expert and reviewer need ≥ 32K output tokens. `cliproxyapi/go/*` exposes only 16.4K, so those roles must use native `opencode-go` (384K) rather than the gateway mirror.
3. **Chokepoint** — a route on `openai-codex` competes with every other Codex route. At most one role family may depend on it.
4. **Independence** — the writer and the reviewer must not share a domain when the allowance, not the model, is the scarce resource.
5. **Latency** — time-to-first-*answer*-token is the number that matters for agent loops; decode speed rarely is.

## 5. Unknowns, kept unknown

- OpenAI Plus/Pro token quota: not published; per-account and model dependent, shown only in the vendor's usage screen.
- Anthropic Max token quota: not published; Opus consumes capacity substantially faster than Sonnet.
- Antigravity per-account quota: not published; work-based.
- OpenCode Go `gemini-4-argon` price row is inconsistent in the vendor table: no assignment may rely on it.
- Live consumption on this host: the CPA Usage Keeper UI (`http://herdr.tail624b7.ts.net:8080`, referenced by the gateway plugin config) is the manual lookup; no script reads it.
