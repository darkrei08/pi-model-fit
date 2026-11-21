# Model Matrix Comparison Refresh (2026-11-20)

## Scope

Authorized refresh of the canonical model matrix, HA failover coverage, current model scan, pricing evidence, and bounded user feedback. No credentials, provider secrets, or inference probes were changed or retried.

## Scan results

Commands:

```text
node scripts/preflight.mjs --json --refresh
node scripts/catalog.mjs --json
node scripts/catalog.mjs --json --update
node scripts/inventory.mjs --json
node scripts/matrix.mjs --table --aliases
node scripts/quota.mjs --table
node scripts/prices.mjs --json
```

- Pi catalog: 87 rows.
- Runtime preflight: 61 models, including 27 `cliproxyapi` and 34 `opencode-go` models.
- Runtime provider states: `cliproxyapi=reachable`, `opencode-go=reachable`; `google-antigravity`, `openai-codex`, and `openrouter=unavailable` in this probe.
- Genuine NEW rows: 11. The 33 `opencode-go` rows flagged NEW on the first pass were baseline artifacts because the previous `seen.json` contained no OpenCode Go entries. The refreshed baseline now records all 87 current rows; the second catalog scan reported no NEW rows.

### Genuine NEW models

```text
openai-codex/gpt-6.1-terra
openai-codex/gpt-6.2-astra
openai-codex/gpt-6.2-sol
anthropic/claude-fable-5-2
anthropic/claude-haiku-5-5
google/gemini-4-argon
google/gemini-4-carbon
google/gemini-4-hydrogen
google/gemini-4-neon
google/gemini-pro-latest
google/gemini-robotics-er-2-preview
```

The full route/limit/price table is in `references/comparison-canon.md` section 7. Models with a 32K output ceiling were not promoted for code generation or review roles.

## HA and matrix changes

Backups:

```text
/root/.pi/agent/ha.json.bak-20261121-refresh
/root/.pi/agent/pi-ha-role-groups.json.bak-20261121-refresh
/root/git/personale/dotenv/pi/agent/pi-ha-role-groups.json.bak-20261121-refresh
```

Changed:

- Added `cliproxyapi/deepseek-v4.1-flash` as the first `scout` HA entry, matching the configured scout route.
- Added `opencode-go/deepseek-v4-pro` to `development` and `reviewer` HA groups.
- Added missing role-to-group bindings: `companion -> summary`, `data-engineer -> development`, `product-designer -> reviewer`, `technical-writer -> summary`, and `visual-designer -> reviewer`.
- Updated `references/comparison-canon.md` with the current scan delta, official OpenCode Go pricing, CLIProxyAPI/Pi price boundary, sources, and community evidence classification.
- Updated `references/plan-allowances.json` with the 2026-11-20 official OpenCode Go source and refresh metadata.
- Regenerated `reports/2026-11-20.md` from live runtime state.

No active role alias target or provider credential was changed in this refresh.

## Price evidence

### Verified

The official OpenCode Go model endpoint (`https://opencode.ai/inference/go/v1/models`) currently reports per-million-token list prices and monthly usage accounting. Examples:

| Route | Input / output | Go / Go Plus / Teams monthly usage |
|---|---:|---:|
| `opencode-go/deepseek-v4.1-flash` | `$0.15 / $0.60` | `$100 / $200 / $105` |
| `opencode-go/deepseek-v4-pro` | `$0.66 / $1.98` | `$15 / $60 / $20` |
| `opencode-go/glm-5.3` | `$1.40 / $4.40` | `$500 / $1000 / $505` |
| `opencode-go/glm-5.3-flash` | `$0.15 / $0.50` | `$60 / $180 / $65` |
| `opencode-go/gpt-6-luna` | `$0.10 / $0.50` | `$15 / $60 / $20` |
| `opencode-go/gemini-4-argon` | `$2 / $10` | `$30 / $120 / $35` |

Official plan prices are Go `$10/month`, Go Plus `$40/month`, and Go Teams `$20/member/month` with a two-member minimum. The 5-hour and weekly values are 20% and 50% of the monthly allowance, not token quotas.

Pi's native catalog and `scripts/prices.mjs` match the native OpenCode Go prices for the DeepSeek routes. Pi's public `cliproxyapi` price source is unavailable (`HTTP 404`).

### Unknown by contract

CLIProxyAPI has no universal static price table. Its official User API documents public `/user/models` without pricing and authenticated `/user/models/accessible` with caller-specific price ladders and observed availability. The local authenticated CLIProxyAPI price endpoint was not queried in this refresh, so gateway markup, accessible-model prices, entitlement, and remaining quota remain UNKNOWN. `models.dev` and LiteLLM values are public list-price cross-checks, not CLIProxyAPI billing facts.

## User feedback evidence

Bounded Reddit research was consulted for leads about DeepSeek Flash speed, DeepSeek Pro timeouts, and latency differences between Pi, OpenCode Go, and first-party routes. The reports are anecdotal, small or uncontrolled, and the page extraction did not provide a reproducible benchmark body. They were recorded as community evidence only and did not change defaults, prices, or entitlement state.

Sources:

- https://opencode.ai/docs/console/go/
- https://opencode.ai/inference/go/v1/models
- https://docs.pi.dev/latest/models
- https://docs.pi.dev/latest/models-configuration
- https://github.com/router-for-me/CLIProxyAPIHome/blob/main/docs/user/api.md
- https://github.com/router-for-me/CLIProxyAPI/blob/main/docs/management-api-v8.md
- https://github.com/router-for-me/pi-cliproxyapi-provider
- https://www.reddit.com/r/opencode/comments/1xkyksb/deepseek_v41_flash_on_opencode_go_vs_the_official/
- https://www.reddit.com/r/opencode/comments/1xdkj9a/considering_opencode_go/
- https://www.reddit.com/r/opencode/comments/1tpt4ou/is_opencode_suppose_to_be_slow/

## Verification

- JSON parse of HA, role-group mirrors, and `plan-allowances.json`: PASS.
- Post-HA `preflight --json --refresh`: PASS; all seven HA groups ready.
- Main repository suite `node --test scripts/*.test.mjs`: PASS, 70/70.
- Dotenv `check-config.sh`: FAIL; its validator still asserts the older gateway-first alias matrix and has an incomplete dotenv role mirror (`companion.md` missing).
- Dotenv `medium-effort-policy.test.mjs`: FAIL, 1/3; same stale matrix assertions and incomplete role mirror.
- Dotenv HA bind test: FAIL before assertions because `pi/agent/pi-ext-roles/roles/companion.md` is missing.
- No inference smoke calls were rerun in this refresh; catalog/preflight evidence is not entitlement or inference proof.

## Open items

1. Authenticated CLIProxyAPI `/user/models/accessible` pricing, availability, account scope, and quota remain unverified.
2. Direct `cliproxyapi/deepseek-v4.1-flash` now has HA coverage but still lacks a fresh successful inference probe in this refresh.
3. Dotenv validators and the dotenv role mirror need a separate reconciliation work unit; this refresh did not rewrite those test contracts or copy missing role prompt files.
4. Community latency/quality observations remain anecdotal and not task-matched.
