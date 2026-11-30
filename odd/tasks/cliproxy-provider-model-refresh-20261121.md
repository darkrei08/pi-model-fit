# CLIProxyAPI provider model refresh
Read through `## Log` before acting. This feature updates the pi-model-fit model matrix from authenticated CLIProxyAPI discovery, with official limits first and benchmark/user evidence second. It must preserve unknown entitlement, quota, and inference state.

## Specs

S1. "Aggiorna l'integrazione in `pi-model-fit` per supportare tutti i nuovi modelli e tutti i tipi di fornitori LLM trovati tramite auth di cliproxy api."

S2. "Aggiorna i modelli alle ultime versioni disponibili."

S3. "Valuta soprattutto le recensioni degli utenti e i benchmark."

S4. "Includi tutti i modelli e i fornitori supportati dalla fonte disponibile."

S5. "Mantieni compatibilità con il comportamento esistente."

S6. "Non inventare modelli, fornitori o dati mancanti."

S7. "Verifica il lavoro con test, controlli statici o una prova locale."

S8. "Se non puoi verificare dati esterni, indica chiaramente il limite."

S9. "vorrei aggiornare i modelli alle ultime versioni disponibili ma soprattutto secondo le recensioni degli utenti e dei benchmark"

S10. Effective routes must be distinguished from catalog-listed, default, mode-only, HA-only, and disabled/subsystem-specific configuration. Credentials and authentication files must not be modified or reproduced.

S11. Provider/model recommendations must use exact `provider/model:effort` routes, output/context floors, billing-domain attribution, official model/catalog limits, and bounded independent or user evidence. Missing entitlement, quota, or inference evidence remains UNKNOWN.

## Tasks

T1 (S1,S4,S6,S10,S11): Inventory authenticated CLIProxyAPI discovery, Pi preflight, catalogs, aliases, roles, modes, HA, and report surfaces. Route: read-only exploration. Status: done, read-only inventory recorded in L2/L3; its artifacts follow in `bc7b9de`.
T2 (S2,S3,S6,S8,S11): Research and normalize every supported provider/model candidate in scope using official sources, task-matched benchmarks, and bounded user evidence. Route: research ledger and dated comparison report. Status: done; normalizer and tests in `bc7b9de`, dated comparison `reports/2026-11-21-comparison.md` in `3776886`.
T3 (S1,S2,S4,S5,S10,S11): Apply only evidence-backed model/alias/role/report updates, preserving existing behavior and credentials. Route: settings/reference/report surfaces. Status: done; live gateway sync in `7b25714`, route application per L4 and the dated comparison; no credential or `ha.json` edit.
T4 (S5,S7,S10): Verify focused behavior, static invariants, preflight/inventory, and repository tests; record unavailable external probes without retry loops. Route: test and validation. Status: done; 72/72 suite and matrix/quota/report checks per L5, tests added in `bc7b9de` and `7b25714`.
T5 (S7,S8): Write the dated report with changed files, providers/models, evidence quality, checks, and remaining unknowns. Route: report and close. Status: done; `reports/2026-11-21-comparison.md` in `3776886`, no inline report section followed L5.

## Log

L1. 2026-11-21: User requested a read-then-update of `pi-model-fit` to support all new models and provider types discovered through CLIProxyAPI authentication, prioritizing user reviews and benchmarks, preserving compatibility, avoiding invented data, verifying the work, and reporting unavailable external evidence.
L2. 2026-11-21: Initial read-only exploration found the active route set in `/root/.pi/agent/settings.json`, role aliases in `/root/.pi/agent/pi-ext-roles/settings.json`, HA in `/root/.pi/agent/ha.json`, dynamic gateway discovery in `/root/.pi/agent/cliproxyapi-models.json`, and the repository discovery path in `scripts/preflight.mjs`, `scripts/inventory.mjs`, `scripts/catalog.mjs`, and `scripts/sources.mjs`. A configured scout confirmed that catalog-listed models are not automatically enabled routes and identified drift in `MODELS.md`, GGA, HA role coverage, mode effort, and disabled/subsystem-specific settings. No source/config mutation has occurred yet.
L3. 2026-11-21: Inventory and preflight completed. The active Pi list exposes 27 `cliproxyapi` routes and 34 `opencode-go` routes; configured auth keys expose `opencode-go` and `google-antigravity` in `auth.json`, while CLIProxyAPI uses its separate base URL/API-key file. The live authenticated OpenCode Go catalog returned 31 models with provider families including DeepSeek, ZhipuAI/GLM, xAI/Grok, Meta/Muse, Tencent/Hy, Moonshot/Kimi, Xiaomi/MiMo, MiniMax, Meituan/LongCat, StepFun, Reflection/Beam, Alibaba/Qwen, Google/Gemini, and Anthropic/Claude. Current selected routes are all Pi-listed, but gateway entitlement/quota remain separate evidence gates.
L4. 2026-11-21: Added the generic `scripts/cliproxyapi-catalog.mjs` normalizer and focused tests. Official catalog metadata plus current Artificial Analysis and bounded Reddit evidence support DeepSeek Flash for high-frequency coding/architecture and Qwen3.8 Flash for multimodal design roles; DeepSeek Pro remains a manual fallback. Enabled all 61 currently Pi-listed gateway/native OpenCode Go routes without changing the global default, added explicit DeepSeek/Qwen aliases, moved architecture/data engineering to DeepSeek Flash, moved product/visual design to Qwen3.8 Flash, and completed missing HA role bindings. Credentials and `ha.json` were not edited.
L5. 2026-11-21: Restored the nine missing dotenv role mirrors from their canonical `/root/.pi/agent/pi-ext-roles/roles` sources and verified all eight affected role files byte-for-byte identical. The full repository suite passed 72/72; JSON parsing, preflight, inventory, matrix, quota, and report generation passed. CLIProxyAPI entitlement, pricing, quota, and per-route inference remain UNKNOWN where not directly probed.
