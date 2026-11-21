# Model Matrix Comparison Refresh (2026-11-21)

## Scope

> **Historical snapshot.** This comparison predates the current CLIProxyAPI-only active role matrix. It is retained for evidence provenance; use [`2026-11-21-final.md`](2026-11-21-final.md) and the current `references/comparison-canon.md` for active routing.

This refresh applies the authenticated CLIProxyAPI/OpenCode Go catalog to the Pi model matrix and role configuration. It covers provider/model normalization, route aliases, role prompts, HA group coverage, billing references, and generated reports. Credentials, authentication files, and provider secrets were not modified or reproduced.

## Evidence

- Authenticated OpenCode Go catalog: 31 models from `https://opencode.ai/inference/go/v1/models`.
- Pi runtime catalog/preflight: 61 routed models, comprising 27 `cliproxyapi` routes and 34 `opencode-go` routes.
- Public cross-checks: models.dev, LiteLLM, and Pi.dev catalogs, recorded in `references/comparison-canon.md` and generated `reports/2026-11-21.md`.
- Independent evidence: bounded Artificial Analysis comparisons and bounded Reddit user reports. User reports are anecdotal and do not establish performance, entitlement, quota, or inference health.
- Official OpenCode Go pricing and allowance values are recorded in `references/plan-allowances.json`; CLIProxyAPI billing remains gateway/account-specific and is not inferred from public catalogs.

## Applied changes

- Added `scripts/cliproxyapi-catalog.mjs` and focused tests to normalize provider families and preserve exact provider/model routes, context/output limits, modalities, and evidence gates.
- Enabled all 61 currently Pi-listed gateway/native OpenCode Go routes in the authorized model surfaces without changing the global default.
- Added explicit DeepSeek Flash/Pro and Qwen Flash aliases.
- Assigned DeepSeek Flash to architecture/data-engineering and Qwen Flash to product/visual design where the recorded evidence supports the fit; retained unknown entitlement, quota, and inference states.
- Completed HA role bindings and preserved existing failover groups and credentials.
- Added the nine missing dotenv role mirrors and verified all eight affected canonical/dotenv role files byte-for-byte identical.
- Regenerated `reports/2026-11-21.md` from current runtime state.

## Verification

| Check | Result |
|---|---|
| `node --test scripts/*.test.mjs` | PASS, 72/72 |
| JSON parse of six runtime/config JSON files and `references/plan-allowances.json` | PASS |
| Canonical/dotenv role mirror comparison | PASS, all eight affected files identical |
| `node scripts/preflight.mjs --json --timeout-ms 10000` | PASS, exit 0 |
| `node scripts/inventory.mjs --json` | PASS, exit 0 |
| `node scripts/matrix.mjs --json --aliases` | PASS, exit 0 |
| `node scripts/quota.mjs --json --no-plan` | PASS, exit 0 |
| `node scripts/report.mjs --out reports/2026-11-21.md` | PASS |

## Remaining unknowns

1. CLIProxyAPI `/user/models/accessible` pricing, entitlement, account scope, and remaining quota were not queried; gateway catalog visibility is not billing or access proof.
2. No new inference smoke call was made for every route. Preflight and catalog checks do not prove inference success.
3. Most provider/model benchmark fields remain `UNKNOWN` unless a current source supplied them. Community evidence remains anecdotal and uncontrolled.
4. Native provider availability is still subject to the local authentication and provider configuration state at run time.
5. The working tree contains unrelated historical/untracked ODD and report artifacts; delivery must include only the coherent files for this refresh.
