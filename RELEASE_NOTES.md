# Release note corrente

Versione: `v0.4.1` - draft locale, senza tag e senza GitHub release.

La release pubblicata `v0.4.0` resta invariata e continua a puntare a `eca1c28`. Questa nota descrive il lavoro confluito localmente in `main` dopo `v0.4.0`.

## Contenuto

- Indici permanenti per parametri di confronto, provider e abbonamenti: `references/parameter-index.*`, `references/provider-index.*` e `references/comparison-table.md`.
- Report generator con guard sul percorso di output: `scripts/report.mjs` rifiuta scritture fuori dal worktree del repository o dalla copia installata.
- Contratto di memoria del repository in `.ai/`: Markdown autorevole, Engram come cache, confini di ownership e decisioni Wayfinder registrate.
- Doctor con probe di capability distinte dalla liveness per Crawl4AI, Playwright e Scrape01.
- SkillOpt con record di evidenza redactato e schema dedicato, senza echo di stdout grezzo.
- Matrice canonica aggiornata per i ruoli di controllo: reviewer, oracle, security e verifier usano `cliproxyapi/gemini-4-hydrogen-xhigh`.
- Route DeepSeek invariate: `opencode-go/deepseek-v4.1-flash:high` per scout, developer e tests-expert; `opencode-go/deepseek-v4-pro:high` per architect, debugger, release e sre.
- Work unit correlati completati nei repository collegati: backup locale e restore drill in `cliproxy-stack`; modulo `ai-memory` first-class in `setup-ai`; specchio configurazione e guardrail aggiornati in `dotenv`.

## Commits inclusi

- `pi-model-fit`: `e8448e8`, `0078154`, `a442d6a`, `46a587a`, `9de5bc5`, `3853553` e i merge dei work unit.
- `dotenv`: `141b06e`.
- `cliproxy-stack`: `073123b`.
- `setup-ai`: `b5fd996`.

## Verifiche locali

- `pi-model-fit`: `node --test scripts/*.test.mjs` PASS, 132/132.
- `dotenv`: `node --test tests/medium-effort-policy.test.mjs` PASS, 4/4.
- `cliproxy-stack`: `node --test scripts/local-ops.test.mjs` PASS, 14/14; restore drill reale PASS.
- `setup-ai`: `bash tests/container-matrix.sh` PASS, matrice container 7/7.
- Verifier indipendente: PASS 8/8, run `f9a49d33-e335-4e07-b7aa-0140cd640833`.

## Non verificato

- Procedi: Non verificato - Inferenza live sulle nuove route Gemini 4.
- Procedi: Non verificato - Esecuzione reale di backup-local.sh con scrittura in data/**.
- Procedi: Non verificato - Login OAuth reale con account attivo.
- Procedi: Non verificato - Windows e macOS nativi per setup-ai: solo container matrix Linux eseguita.
- Release/tag v0.4.1: differito perché fuori dallo scope approvato della mappa.

## Stato consegna

Nessun blocco operativo per merge e release note.

Ho saltato push, tag, GitHub release, probe live, backup reale e login OAuth. Non eseguo quelle azioni.

Rischio residuo: la configurazione live è già sulla nuova route Gemini 4. Il codice e le note di rilascio non sono ancora pubblicati.

Nessun push eseguito. Il merge in `main` è locale e i commit dei repository collegati restano sui rispettivi branch locali. La release `v0.4.0` non è stata riscritta.
