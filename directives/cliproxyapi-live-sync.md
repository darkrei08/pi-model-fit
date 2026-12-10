# Directive: live CLIProxyAPI price and model sync

This repository had no dedicated directive folder; `directives/` is created here. `.ai/CONTEXT.md` declares `directives/` the home for durable per-domain task directives, while repository-wide operator rules stay in `.ai/directives.md`, which remains authoritative on any conflict. This file holds only the live-sync procedure. The existing Prompt System entry points remain `prompts/model-fit-refresh.md`, `prompts/model-fit-roles.md` and `prompts/model-fit-plan.md`.

## Purpose

Keep model routing decisions tied to the authenticated CLIProxyAPI gateway state instead of cached or public catalog claims. Run this before changing an alias, an HA group or a price row.

## Steps

1. **Detect CLIProxyAPI.** Read `/root/.pi/agent/cliproxyapi.json`. Require a non-empty `baseUrl` and `apiKey`. Never print, log or write the key. Confirm the provider is installed with `pi list` and that `pi --list-models` exposes `cliproxyapi/*` routes. If detection fails, stop and report `NOT RUN`; do not fall back to a public catalog.
2. **Sync the live model list.** Call `${baseUrl}/v1/models?client_version=pi` with `Authorization: Bearer <apiKey>`. Save the unmodified response, the UTC timestamp and the redacted endpoint under `references/gateway-sync/<YYYY-MM-DD>/` as a local-only capture: the raw payload (`gateway-models.raw.json`) is gitignored and never tracked (#62); only its sha256 travels in the derived output. A model that the gateway no longer lists is not a candidate.
3. **Sync prices.** Fetch the official models.dev JSON catalog, select the rows that match the synced gateway ids, and save them with source URL and access date in the same dated folder (local-only raw `prices.raw.json`, gitignored; its sha256 travels in `derivedFrom`). Keep billing domains separate: `go/*` is OpenCode Go, `gpt-*` is Codex, `claude-*` and `gemini-*` are gateway upstreams whose plan cost is opaque unless the vendor states it. Never convert a dollar allowance into tokens without a vendor formula.
4. **Write the result.** Produce the derived `catalog.json` wrapper (`derivedFrom` provenance with source URL, capture time and raw sha256; `rows` with exact `cliproxyapi/<id>` route, context, output, effort levels, matched price) and `sync.json` (timestamp, endpoint without credentials, HTTP state, counts, unmatched ids, same `derivedFrom`). Do not edit `reports/**`, `odd/tasks/**` or `*.bak`.
5. **Choose routes.** Apply the Prompt System criteria in `prompts/model-fit-refresh.md`: benchmark evidence from `references/source-index.md`, cost from the synced price rows, quota from `references/plan-quota-matrix.md` and `references/subscription-gateway-evidence.md`. Keep the four evidence gates distinct: `Pi-listed`, `entitled`, `inference-verified`, `quota-verified`. Catalog visibility is not entitlement. For a route on the OpenCode Go $10 plan prefer free models and `deepseek-v4.1-flash` or `deepseek-v4.1-pro`.
6. **Verify.** After any route change, `pi -p --no-extensions -e /root/.pi/agent/npm/node_modules/@router-for-me/pi-cliproxyapi-provider/extensions/index.ts --model <route> "Reply with exactly OK"` must answer for each changed alias. Plain `--no-extensions` hides `cliproxyapi/*` routes. A timeout is classified only after a sequential re-run.

Run with:

```
node scripts/cliproxyapi-sync.mjs
```
