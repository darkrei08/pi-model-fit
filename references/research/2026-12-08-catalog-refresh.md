# Route catalog refresh: adopt the 2026-12-06 gateway snapshot

Wayfinder ticket #94, child of map #91, `darkrei08/pi-model-fit`.

## Decision

Adopted the existing, untracked `references/gateway-sync/2026-12-06/` snapshot
(`catalog.json`, `gateway-models.raw.json`, `prices.raw.json`, `sync.json`)
instead of generating a duplicate. It is the newest dated snapshot on disk and
it is internally consistent. A live gateway refresh was not run: the gateway
answers `401 Missing API key` without a client key, and this task is read-only
with no credentials.

`scripts/rank-check.mjs` now resolves the newest dated directory under
`references/gateway-sync/` in one place (`newestGatewaySnapshot()`), so a future
refresh only has to add a directory.

## Commands run

All numbers below come from these commands, run in
`/root/.herdr/worktrees/pi-model-fit/evolution`.

| Command | Result used |
| --- | --- |
| `node scripts/rank-check.mjs` before the change | `universe  catalog 37, listed 127, gap 106`; `summary  roles=15 assigned=3 insufficient=12 capacity-blocked=0 unroutable=0` |
| `node scripts/rank-check.mjs` after the change | `universe  catalog 100, listed 127, gap 39`; `summary  roles=15 assigned=3 insufficient=12 capacity-blocked=0 unroutable=0` |
| `node scripts/inventory.mjs --json` | 127 listed routes: cliproxyapi 90, opencode-go 32, workflow 5 |
| `curl -sS -m 5 'http://127.0.0.1:8317/v1/models?client_version=pi'` | HTTP 401, `{"error":"Missing API key"}` |
| snapshot consistency check (Node one-liner over the four files) | catalog 100 rows, raw models 100, duplicate routes 0, raw/catalog field mismatches 0 |
| `npm test` | 188 tests, 188 pass, 0 fail |

`sync.json` of the adopted snapshot records `syncedAt 2026-12-06T09:01:25.504Z`,
gateway endpoint `http://127.0.0.1:8317`, gateway status 200, prices source
`https://models.dev/api.json` status 200, 86 matched models and 14 unmatched
models, `modelCount 100`.

## Before and after

| Measure | Before (2026-11-21 catalog) | After (2026-12-06 catalog) |
| --- | --- | --- |
| Catalog rows | 37 | 100 |
| Listed routes | 127 | 127 |
| Universe gap | 106 | 39 |
| Roles assigned | 3 | 3 |
| Roles insufficient | 12 | 12 |
| Roles capacity-blocked | 0 | 0 |
| Roles unroutable | 0 | 0 |

The gap is 39, not 0, because the catalog is a CLIProxyAPI gateway snapshot and
the live Pi list also contains direct OpenCode Go provider routes, workflow alias
entries, and two gateway routes added after the snapshot.

## Verdict delta per role

No role changes verdict. The larger catalog adds candidates to every role, so
the evidence-stage counts move while the winners do not.

| Role | Before verdict | After verdict | What moved |
| --- | --- | --- | --- |
| architect | insufficient evidence (6 missing) | insufficient evidence (8 missing) | 6 to 7 verified candidates; delivery still unverified |
| debugger | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| developer | assigned `cliproxyapi/gpt-6-luna:medium` | assigned `cliproxyapi/gpt-6-luna:medium` | 6 to 7 verified; 1 new candidate fails evidence, 6 ranked both times |
| market-researcher | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same as architect |
| marketing-strategist | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| oracle | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| release | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| researcher | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| reviewer | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| scout | assigned `cliproxyapi/go/iceman-contributor-free:low` | assigned `cliproxyapi/go/iceman-contributor-free:low` | 13 to 72 verified, 13 ranked both times |
| security | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same as architect |
| sre | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |
| summarizer | assigned `cliproxyapi/go/iceman-contributor-free:low` | assigned `cliproxyapi/go/iceman-contributor-free:low` | 13 to 72 verified, 13 ranked both times |
| tests-expert | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same as architect |
| verifier | insufficient evidence (6 missing) | insufficient evidence (8 missing) | same |

The assigned/insufficient delta is therefore 3/12 before and 3/12 after. The
missing-row count for each insufficient role rises from 6 to 8 because two more
gateway routes pass eligibility and shape and then stop at evidence.

## Routes with no row after the refresh

39 listed routes remain. Each line is `route - reason`.

### CLIProxyAPI gateway routes (2)

| Route | Reason |
| --- | --- |
| cliproxyapi/subq-savant-1.4-free | Live gateway route with no row in the 2026-12-06 snapshot. Covering it needs a fresh authenticated gateway read; no client key was used. |
| cliproxyapi/go/subq-savant-1.4-free | Same, OpenCode Go variant. |

### Direct OpenCode Go provider routes (32)

These are routes of provider `opencode-go`, not CLIProxyAPI routes. The
`gateway-sync` catalog only contains `cliproxyapi/*` rows, so these route ids can
never match a gateway row even when the same upstream model is listed under
`cliproxyapi/go/*`. They are not inferred from the gateway snapshot.

| Route | Reason |
| --- | --- |
| opencode-go/beam-contributor | Direct OpenCode Go provider route, outside the gateway catalog. |
| opencode-go/claude-haiku-5-5 | Same. |
| opencode-go/deepseek-v4-pro | Same. |
| opencode-go/deepseek-v4.1-flash | Same. |
| opencode-go/gemini-4-argon | Same. |
| opencode-go/glm-5.3 | Same. |
| opencode-go/glm-5.3-flash | Same. |
| opencode-go/glm-5.4 | Same. |
| opencode-go/gpt-5.6-luna | Same. |
| opencode-go/gpt-6-luna | Same. |
| opencode-go/grok-4.7 | Same. |
| opencode-go/hy3 | Same. |
| opencode-go/hy4 | Same. |
| opencode-go/hy4-flash | Same. |
| opencode-go/hy4-preview | Same. |
| opencode-go/iceman-contributor-free | Same. |
| opencode-go/kimi-k3 | Same. |
| opencode-go/kimi-k3.1-pro | Same. |
| opencode-go/longcat-2.5 | Same. |
| opencode-go/mimo-v2.6-flash | Same. |
| opencode-go/mimo-v2.6-pro | Same. |
| opencode-go/minimax-m3 | Same. |
| opencode-go/minimax-m3.1-flash | Same. |
| opencode-go/minimax-m4 | Same. |
| opencode-go/muse-spark-1.2-contributor | Same. |
| opencode-go/muse-spark-1.3-contributor | Same. |
| opencode-go/qwen3.7-plus | Same. |
| opencode-go/qwen3.8-flash | Same. |
| opencode-go/qwen3.8-max | Same. |
| opencode-go/qwen4-max | Same. |
| opencode-go/step-5 | Same. |
| opencode-go/subq-savant-1.4-free | Same. |

### Workflow alias entries (5)

`node scripts/inventory.mjs --json` reports these as provider `workflow` with
context `0` and max output `0`. They are workflow alias pseudo-models, not model
routes, so the gateway catalog cannot contain them.

| Route | Reason |
| --- | --- |
| workflow/developer-model | Workflow alias, context 0, max output 0, not a gateway model. |
| workflow/oracle-model | Same. |
| workflow/researcher-model | Same. |
| workflow/reviewer-model | Same. |
| workflow/scout-model | Same. |

## Values that stayed null

Scope: the fields the ticket names for a catalog row (context, max output,
effort ladder, prices) plus the per-price cost fields of the adopted snapshot.
Every value below is null in `references/gateway-sync/2026-12-06/catalog.json`
because the gateway or models.dev did not publish it. None was inferred.

Summary:

- context null: 0 rows.
- effort ladder null or empty: 0 rows.
- max output null: 83 of 100 rows.
- prices empty and preferredPriceProvider null: 14 of 100 rows.
- price rows with the whole cost object null: 22.
- price rows with cost present but cache_read null: 17.
- price rows with cost present but cache_write null: 148.
- price rows with cost.input or cost.output null: 0.

For the 73 live routes among the 83 max-output nulls, `scripts/rank-check.mjs`
uses the runtime Pi listing shape (`pi --list-models` via `inventory.mjs`) when
it is present; the catalog value itself stays null. The other 10 are not live.

### Max output null (83)

cliproxyapi/go/gpt-6-luna, cliproxyapi/go/gpt-5.6-luna, cliproxyapi/beam-contributor, cliproxyapi/go/beam-contributor, cliproxyapi/beam-free, cliproxyapi/go/beam-free, cliproxyapi/claude-haiku-5-5, cliproxyapi/go/claude-haiku-5-5, cliproxyapi/deepseek-v4-pro, cliproxyapi/go/deepseek-v4-pro, cliproxyapi/deepseek-v4.1-flash, cliproxyapi/go/deepseek-v4.1-flash, cliproxyapi/gemini-3.1-flash-image, cliproxyapi/gemini-4-argon, cliproxyapi/go/gemini-4-argon, cliproxyapi/gemini-decision-1, cliproxyapi/go/gemini-decision-1, cliproxyapi/gemini-embedding-2, cliproxyapi/go/gemini-embedding-2, cliproxyapi/glm-5.3, cliproxyapi/go/glm-5.3, cliproxyapi/glm-5.3-flash, cliproxyapi/go/glm-5.3-flash, cliproxyapi/glm-5.4, cliproxyapi/go/glm-5.4, cliproxyapi/gpt-image-1.5, cliproxyapi/gpt-image-2, cliproxyapi/gpt-image-2.5, cliproxyapi/gpt-image-2.5-flare, cliproxyapi/gpt-image-2.5-sunburst, cliproxyapi/gpt-image-2.6, cliproxyapi/gpt-image-2.6-flare, cliproxyapi/gpt-image-2.6-sunburst, cliproxyapi/go/gpt-6-luna-decision, cliproxyapi/gpt-6-luna-decision, cliproxyapi/go/grok-4.7, cliproxyapi/grok-4.7, cliproxyapi/go/hy3, cliproxyapi/hy3, cliproxyapi/go/hy4, cliproxyapi/hy4, cliproxyapi/go/hy4-flash, cliproxyapi/hy4-flash, cliproxyapi/go/hy4-preview, cliproxyapi/hy4-preview, cliproxyapi/go/iceman-contributor-free, cliproxyapi/iceman-contributor-free, cliproxyapi/go/jev-1.14, cliproxyapi/jev-1.14, cliproxyapi/go/kimi-k3, cliproxyapi/kimi-k3, cliproxyapi/go/kimi-k3.1-pro, cliproxyapi/kimi-k3.1-pro, cliproxyapi/go/longcat-2.5, cliproxyapi/longcat-2.5, cliproxyapi/go/mimo-v2.6-flash, cliproxyapi/mimo-v2.6-flash, cliproxyapi/go/mimo-v2.6-pro, cliproxyapi/mimo-v2.6-pro, cliproxyapi/go/minimax-m3, cliproxyapi/minimax-m3, cliproxyapi/go/minimax-m3.1-flash, cliproxyapi/minimax-m3.1-flash, cliproxyapi/go/minimax-m4, cliproxyapi/minimax-m4, cliproxyapi/go/muse-spark-1.2-contributor, cliproxyapi/muse-spark-1.2-contributor, cliproxyapi/go/muse-spark-1.3-contributor, cliproxyapi/muse-spark-1.3-contributor, cliproxyapi/go/qwen3-embedding-8b, cliproxyapi/qwen3-embedding-8b, cliproxyapi/go/qwen3.7-plus, cliproxyapi/qwen3.7-plus, cliproxyapi/go/qwen3.8-flash, cliproxyapi/qwen3.8-flash, cliproxyapi/go/qwen3.8-max, cliproxyapi/qwen3.8-max, cliproxyapi/go/qwen4-max, cliproxyapi/qwen4-max, cliproxyapi/go/step-5, cliproxyapi/step-5, cliproxyapi/go/text-embedding-3-small, cliproxyapi/text-embedding-3-small

### Prices empty and preferredPriceProvider null (14)

cliproxyapi/gpt-6-chat-thinking, cliproxyapi/codex-auto-review, cliproxyapi/gemini-3.8-flash-tiered, cliproxyapi/gemini-4-hydrogen-xhigh, cliproxyapi/gemini-decision-1, cliproxyapi/go/gemini-decision-1, cliproxyapi/gpt-image-2.5, cliproxyapi/gpt-image-2.6, cliproxyapi/gpt-image-2.6-flare, cliproxyapi/gpt-image-2.6-sunburst, cliproxyapi/go/gpt-6-luna-decision, cliproxyapi/gpt-6-luna-decision, cliproxyapi/go/jev-1.14, cliproxyapi/jev-1.14

These are exactly the 14 models listed as unmatched in the snapshot's
`sync.json` prices section.

### Whole cost object null (22 price rows)

cliproxyapi/gpt-6.1-sol (steadyrouter); cliproxyapi/deepseek-v4.1-flash (steadyrouter); cliproxyapi/go/deepseek-v4.1-flash (steadyrouter); cliproxyapi/gemini-embedding-2 (sap-ai-core); cliproxyapi/go/gemini-embedding-2 (sap-ai-core); cliproxyapi/glm-5.3-flash (steadyrouter); cliproxyapi/go/glm-5.3-flash (steadyrouter); cliproxyapi/gpt-image-2 (openai); cliproxyapi/gpt-image-2 (kenari); cliproxyapi/gpt-image-2 (azure); cliproxyapi/gpt-image-2.5-flare (azure); cliproxyapi/gpt-image-2.5-flare (azure-cognitive-services); cliproxyapi/gpt-image-2.5-sunburst (azure); cliproxyapi/gpt-image-2.5-sunburst (azure-cognitive-services); cliproxyapi/go/grok-4.7 (steadyrouter); cliproxyapi/grok-4.7 (steadyrouter); cliproxyapi/go/qwen3.8-flash (steadyrouter); cliproxyapi/qwen3.8-flash (steadyrouter); cliproxyapi/go/qwen3.8-max (steadyrouter); cliproxyapi/qwen3.8-max (steadyrouter); cliproxyapi/go/step-5 (stepfun-ai-step-plan); cliproxyapi/step-5 (stepfun-ai-step-plan)

### cost.cache_read null (17 price rows, grouped by route)

- cliproxyapi/gemini-3.1-flash-image: google, aihubmix
- cliproxyapi/gemini-embedding-2: google
- cliproxyapi/go/gemini-embedding-2: google
- cliproxyapi/gpt-image-1.5: aihubmix
- cliproxyapi/go/muse-spark-1.3-contributor: bothub
- cliproxyapi/muse-spark-1.3-contributor: bothub
- cliproxyapi/go/qwen3-embedding-8b: scaleway, regolo-ai
- cliproxyapi/qwen3-embedding-8b: scaleway, regolo-ai
- cliproxyapi/go/text-embedding-3-small: azure, azure-cognitive-services, sap-ai-core
- cliproxyapi/text-embedding-3-small: azure, azure-cognitive-services, sap-ai-core

### cost.cache_write null (148 price rows, grouped by route)

- cliproxyapi/beam-contributor: opencode-go
- cliproxyapi/go/beam-contributor: opencode-go
- cliproxyapi/beam-free: opencode-go, opencode
- cliproxyapi/go/beam-free: opencode-go, opencode
- cliproxyapi/deepseek-v4-pro: opencode-go, deepseek, kenari
- cliproxyapi/go/deepseek-v4-pro: opencode-go, deepseek, kenari
- cliproxyapi/deepseek-v4.1-flash: opencode-go, azure
- cliproxyapi/go/deepseek-v4.1-flash: opencode-go, azure
- cliproxyapi/gemini-3-flash: neon, opencode
- cliproxyapi/gemini-3.1-flash-image: google, requesty, aihubmix
- cliproxyapi/gemini-3.1-flash-lite: google
- cliproxyapi/gemini-3.5-flash-lite: google, requesty, opper
- cliproxyapi/gemini-4-argon: google, neon, kenari
- cliproxyapi/go/gemini-4-argon: google, neon, kenari
- cliproxyapi/gemini-embedding-2: google
- cliproxyapi/go/gemini-embedding-2: google
- cliproxyapi/glm-5.3: opencode-go, cheapaimodel
- cliproxyapi/go/glm-5.3: opencode-go, cheapaimodel
- cliproxyapi/glm-5.3-flash: opencode-go
- cliproxyapi/go/glm-5.3-flash: opencode-go
- cliproxyapi/glm-5.4: opencode-go, ollama-cloud
- cliproxyapi/go/glm-5.4: opencode-go, ollama-cloud
- cliproxyapi/gpt-image-1.5: azure, azure-cognitive-services, aihubmix
- cliproxyapi/gpt-image-2.5-flare: aihubmix
- cliproxyapi/gpt-image-2.5-sunburst: aihubmix
- cliproxyapi/go/grok-4.7: opencode-go, azure
- cliproxyapi/grok-4.7: opencode-go, azure
- cliproxyapi/go/hy3: opencode-go, kenari, aihubmix
- cliproxyapi/hy3: opencode-go, kenari, aihubmix
- cliproxyapi/go/hy4: opencode-go, kenari, ollama-cloud
- cliproxyapi/hy4: opencode-go, kenari, ollama-cloud
- cliproxyapi/go/hy4-flash: opencode-go, kenari
- cliproxyapi/hy4-flash: opencode-go, kenari
- cliproxyapi/go/hy4-preview: opencode-go, vancine, aihubmix
- cliproxyapi/hy4-preview: opencode-go, vancine, aihubmix
- cliproxyapi/go/iceman-contributor-free: opencode-go
- cliproxyapi/iceman-contributor-free: opencode-go
- cliproxyapi/go/kimi-k3: neon, kenari
- cliproxyapi/kimi-k3: neon, kenari
- cliproxyapi/go/kimi-k3.1-pro: azure, abliteratedllm
- cliproxyapi/kimi-k3.1-pro: azure, abliteratedllm
- cliproxyapi/go/mimo-v2.6-flash: xiaomi, opencode-go, ollama-cloud
- cliproxyapi/mimo-v2.6-flash: xiaomi, opencode-go, ollama-cloud
- cliproxyapi/go/mimo-v2.6-pro: xiaomi, opencode-go, ollama-cloud
- cliproxyapi/mimo-v2.6-pro: xiaomi, opencode-go, ollama-cloud
- cliproxyapi/go/minimax-m3: opencode-go, kenari, abliteratedllm
- cliproxyapi/minimax-m3: opencode-go, kenari, abliteratedllm
- cliproxyapi/go/minimax-m3.1-flash: opencode-go, ollama-cloud, cheapest-token
- cliproxyapi/minimax-m3.1-flash: opencode-go, ollama-cloud, cheapest-token
- cliproxyapi/go/minimax-m4: opencode-go, kenari, empiriolabs
- cliproxyapi/minimax-m4: opencode-go, kenari, empiriolabs
- cliproxyapi/go/muse-spark-1.2-contributor: opencode-go, meta, llmgateway
- cliproxyapi/muse-spark-1.2-contributor: opencode-go, meta, llmgateway
- cliproxyapi/go/muse-spark-1.3-contributor: opencode-go, meta, bothub
- cliproxyapi/muse-spark-1.3-contributor: opencode-go, meta, bothub
- cliproxyapi/go/qwen3-embedding-8b: scaleway, regolo-ai
- cliproxyapi/qwen3-embedding-8b: scaleway, regolo-ai
- cliproxyapi/go/qwen3.8-flash: vancine
- cliproxyapi/qwen3.8-flash: vancine
- cliproxyapi/go/qwen3.8-max: abliteratedllm
- cliproxyapi/qwen3.8-max: abliteratedllm
- cliproxyapi/go/qwen4-max: empiriolabs, requesty
- cliproxyapi/qwen4-max: empiriolabs, requesty
- cliproxyapi/go/step-5: opencode-go, empiriolabs
- cliproxyapi/step-5: opencode-go, empiriolabs
- cliproxyapi/go/text-embedding-3-small: azure, azure-cognitive-services, sap-ai-core
- cliproxyapi/text-embedding-3-small: azure, azure-cognitive-services, sap-ai-core

## Limits of this refresh

- The gateway was not re-read. Without a client key the endpoint returns 401,
  so the 2026-12-06 snapshot is the newest usable gateway shape.
- No value was filled from the live Pi listing into the catalog. `rank-check`
  applies runtime shape at read time, which keeps the snapshot honest.
- No inference call and no quota experiment was run.
