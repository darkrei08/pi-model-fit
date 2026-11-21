# Model-fit refresh 2026-11-19

Authorized execution of the bounded pi-model-fit evidence, research, canonical-data refresh, and dated report. Provider configuration and pi-ext-roles remain read-only.

## Specs

1. S1: "Esegui." Run the bounded evidence scripts in the requested order and read the doctor verdict before research.
2. S2: "Cover every candidate: each model already used by a role or alias, plus every `NEW` row from the catalog."
3. S3: "every material cell goes into the canonical parameter table in `references/comparison-canon.md`, all parameters filled or `UNKNOWN` with the reason; ambiguous vendor claims stay disputed with both values;"
4. S4: "references/model-observations.json gains a row only where a real measurement was read, with its source and access date;"
5. S5: "references/plan-allowances.json gains prices, allowances or retention only from the vendor's own page;"
6. S6: "Write `reports/<today>.md` with, in this order: source access status and provider availability (`ok` / `UNKNOWN` / `NOT RUN`); the toolchain verdict; the role and alias matrix; the plan and allowance section; a `Comparison` table for the routes in scope using the canonical parameters; the recommended deltas against the live `pi-ext-roles/settings.json`; what did not change and why; and an `Open items` list naming every `UNKNOWN` and every unresolved claim."
7. S7: "never edit `pi-ext-roles`, `ha.json` or provider configuration from this command — report deltas, then ask."
8. S8: "Guarda che la ricerca è l'aggiornamento dei modelli da applicare rispettivamente ai tipi di abbonamento che hai trovato. Deve essere questa la direttiva. Cioè io non devo consumare token e subito la quota settimanale oraria, ovviamente non devi impostare il massimo possibile, ma rispetto al bilanciamento opportuno che si può effettuare per gli abbonamenti che hai trovato. Ovviamente, Open Code Go devi utilizzare i modelli più altamente performanti anche a livello di costo. Tutti dicono: di PSIC, 4.1 Flash, o il Pro, in certe occasioni, o GLM e ovviamente con la skill Agent Search e con tutta la suite data search stack puoi capire quale dei modelli sia più opportuno utilizzare."

## Tasks

- T1 [S1] Run evidence scripts and preserve bounded outputs; commit: none yet.
- T2 [S2,S8] Research configured and NEW candidates through the ordered source toolchain, matching models to detected subscription billing domains and cost/performance trade-offs; commit: none yet.
- T3 [S3-S5] Update canonical comparison, measured observations, and vendor-only allowances; commit: none yet.
- T4 [S6-S8] Write the dated report with subscription-aware deltas and verify no provider configuration was changed; commit: none yet.
- T5 [S3-S6] Re-run matrix and focused checks; commit: none yet.

## Log

L1. Work in `/root/git/personale/pi.dev/pi-model-fit`. Execute the requested evidence scripts, read the doctor verdict, follow the bounded source order, cover configured and NEW candidates, update canonical data only from evidence, write today's report, and never mutate pi-ext-roles, ha.json, or provider configuration.
L2. 2026-11-19: Doctor reported full research refresh possible: Firecrawl API/MCP, Crawl4AI, Lightpanda, BrowserOS, scrape01, CPA usage keeper, Chromium, Node, Docker, and curl were usable; Playwright endpoint remained UNKNOWN.
L3. 2026-11-19: Four provider-scoped read-only research agents completed. Their claims are retained with source URLs and UNKNOWN/UNVERIFIED states; no authenticated inference probes were run.
L4. 2026-11-19: The user clarified that recommendations must be subscription-aware, minimize Codex/opaque quota burn, avoid maximum effort by default, and favor high-performance/cost OpenCode Go candidates such as DeepSeek 4.1 Flash/Pro and GLM where evidence supports them; no live configuration mutation is authorized.
L5. 2026-11-19: Updated canonical ledger, dated observations, vendor allowance refresh metadata, and `reports/2026-11-19.md`; post-edit matrix header advanced to 2026-11-19, all 70 script tests passed, JSON parsing passed, and `git diff --check` passed. No commit was created.
