# Feature: full model x effort benchmark and source-index inputs
Branch: main (local work-unit commits only; no push/PR requested)
Delivery strategy: local commits for benchmark data and source-index updates; no configuration change applied
Test runner: `node --test scripts/*.test.mjs` plus static `node scripts/benchmark.mjs --json`

## Specs

S1. User request verbatim: "Esegui un benchmark completo dei modelli disponibili. L'utente ti autorizza a eseguirlo. In base al tipo di abbinamento, associa a ogni modello il livello di effort adatto."
S2. Source constraints verbatim: "Prima leggi i file che elencano i modelli disponibili, il formato dei benchmark e il modo in cui si imposta l'effort. Usa solo i modelli e i livelli di effort che trovi lì. Non inventarne."
S3. Pre-measurement requirement verbatim: "Definisci i tipi di abbinamento prima di misurare e scrivili in un file."
S4. Uniformity verbatim: "Esegui gli stessi task, con le stesse condizioni, su ogni modello e ogni livello di effort."
S5. Evidence verbatim: "Per ogni esecuzione registra modello, effort, esito, tempo e token o costo se disponibili. Salva i risultati grezzi e un riepilogo."
S6. Derivation verbatim: "Ricava l'abbinamento modello–effort dai risultati misurati, non da stime. Non modificare la configurazione esistente; se serve una modifica, proponila nel report."
S7. Output verbatim: "Una tabella modello × effort con i risultati. La mappatura tipo di abbinamento → modello + effort. L'elenco dei file creati e modificati. Cosa non hai potuto verificare e perché."
S8. Added source-index scope verbatim: "glinirl dei sirgento dei benchmark e poi fare ricerca online deinsiti ufficiainquelli sono i sorgenti da tenere slavati in in dincie di pi mdoel fit che devonoe ssere i oriki ad essere analizzati ler future comaprazioni e d asosciazion di mdoelli ed aggioenanento della matrice canonica". Interpretation recorded as assumption: benchmark source inputs and opened official sites must be saved in the pi-model-fit source index as the canonical inputs for future comparisons, model association and canonical matrix updates. If this interpretation is wrong, the human must correct it.
S9. Repository sources only: matching types come from `references/rubric.md:3-13`; model/effort universe comes from `references/gateway-sync/2026-11-21/catalog.json` and the authorized inference grammar in `directives/cliproxyapi-live-sync.md:16`. The static benchmark command is `node scripts/benchmark.mjs --json` and its methodology says inference, latency, quota and token consumption are not probed (`scripts/benchmark.mjs:57`).

## Tasks

T1 | S1-S2,S9 | parent inline | done | read model, benchmark and effort sources; open ODD ledger
T2 | S3 | parent inline | in_progress | write matching-types definition before measurement
T3 | S4-S5 | parent inline | pending | run uniform probe suite for every model x effort, save raw and summary
T4 | S6 | parent inline | pending | derive mapping from measured results only; propose, do not apply, config changes
T5 | S8 | delegated researcher + parent | pending | open official benchmark sites and save them in source index
T6 | S7 | parent inline | pending | final report and verification

## Log

L1. User request verbatim (benchmark task):

## Obiettivo
Esegui un benchmark completo dei modelli disponibili. L'utente ti autorizza a eseguirlo. In base al tipo di abbinamento, associa a ogni modello il livello di effort adatto.

## Contesto
Lavori nella directory `pi-model-fit`. Prima leggi i file che elencano i modelli disponibili, il formato dei benchmark e il modo in cui si imposta l'effort. Usa solo i modelli e i livelli di effort che trovi lì. Non inventarne.

## Requisiti
- Definisci i tipi di abbinamento prima di misurare e scrivili in un file.
- Esegui gli stessi task, con le stesse condizioni, su ogni modello e ogni livello di effort.
- Per ogni esecuzione registra modello, effort, esito, tempo e token o costo se disponibili.
- Salva i risultati grezzi e un riepilogo.
- Ricava l'abbinamento modello–effort dai risultati misurati, non da stime.
- Non modificare la configurazione esistente; se serve una modifica, proponila nel report.

## Output
- Una tabella modello × effort con i risultati.
- La mappatura tipo di abbinamento → modello + effort.
- L'elenco dei file creati e modificati.
- Cosa non hai potuto verificare e perché.

L2. Added user request verbatim: "glinirl dei sirgento dei benchmark e poi fare ricerca online deinsiti ufficiainquelli sono i sorgenti da tenere slavati in in dincie di pi mdoel fit che devonoe ssere i oriki ad essere analizzati ler future comaprazioni e d asosciazion di mdoelli ed aggioenanento della matrice canonica".

L3. 2026-11-21: sources read. Gateway sync catalog has 37 ids and 159 model x effort cases when each catalog effort array is used; the two Claude rows have no effort array and are represented by the single `off` case already used by live role routes. `ultra` is present in the gateway catalog but absent from the route normalizer and rejected by the CLI with a custom-model warning; it will still be probed and its actual error recorded. Format-only JSON probe confirmed `message_end` carries `usage.input`, `usage.output`, `usage.totalTokens` and `usage.cost`, so token/cost can be recorded when the route answers. No benchmark measurement has been run yet.

L4. Benchmark completed: 636 runs across 159 model x effort cases and four uniform tasks. After sequential recheck of timeout cases, 274 runs PASS and 362 FAIL; 31 timeout observations remain blocked. The fixed ranking selects `cliproxyapi/gpt-6-luna:low` for every rubric type as the fastest 4/4 metadata-eligible candidate. This is a proposal only; no config was changed. Raw and summary data are in `references/benchmarks/2026-11-21/`. The benchmark source inputs and opened official sites were added as canonical future inputs in `references/source-index.md` and `references/source-index.json`; `llmbenchmark.ai` was opened with HTTP 200 and added to the machine-readable index.

L5. GGA review rejected the first mapping derivation because it ranked by total task passes instead of the predeclared required-task pass count. The ranking in `scripts` was corrected to follow matching-types.md rule 3 exactly; raw measurements were not changed. Regenerated mapping now selects `cliproxyapi/gpt-6-luna:xhigh` for code/review/architect types and `:low` for scout/researcher/summarizer. The first commit attempt also failed because `results.json` exceeded the reviewer input limit; the duplicate raw stdout field was removed from that parsed file while `raw.jsonl` keeps the full raw output.

L6. Second GGA review found two report defects: duplicated mapping section and no reconciliation between rule 3 (type-specific choice) and rule 4 (per-model suitable effort). `report.md` now has one authoritative mapping and an explicit reconciliation: `gpt-6-luna:low` is the per-model effort (4/4), while `gpt-6-luna:xhigh` is faster on the required tasks for code/review/architect types. Measurements and mapping data unchanged.

L7. Third GGA review found two evidence defects: Arena/X/Reddit rows still read like consulted sources although their bodies were not opened, and unavailable token/cost values were rendered as zero. Source rows now say NOT OPENED/NOT READ when applicable, and summary/report render unavailable usage as UNKNOWN. Measurements and ranking unchanged.

L8. Late official-source researcher pass reopened OpenAI, Anthropic, Google, OpenCode, models.dev, LiteLLM, Artificial Analysis, llmbenchmark and LLM Arena. Verified in parent: llmbenchmark dataset returns HTTP 200 with 28,866,041 bytes and JSON shape, Arena renders via BrowserOS while anonymous clients get 403. Source index now records the board dates, methodology version drift, filter uncertainty and D1-D6 reconciliation items. Canonical matrix values were not changed from these contradictions without a resolution probe.
