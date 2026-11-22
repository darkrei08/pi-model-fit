# Feature: close open work and gate data-search before research
Branch: main (push authorized; no PR requested)
Delivery strategy: one small work-unit commit per closed task; no canonical matrix file edited
Test runner: `node --test scripts/*.test.mjs`, `node scripts/doctor.mjs`, `git status --porcelain`

## Specs

S1. User scope verbatim: "Chiudi tutte le attività davvero in sospeso nel repository e pubblicale su origin. Poi attendi che il data search stack (`agent-reach` + `bladebro`) sia completo e pushato. Solo dopo riprendi la ricerca e la rianalisi di modelli e prezzi. Confronta la matrice canonica con i modelli più capaci, non solo con i più economici."
S2. Evidence rule verbatim: "Tratti i ledger in `odd/tasks/` come evidenza, non come verità: una riga `pending` può essere già chiusa da un commit successivo. Non inventi capacità, prodotti o comportamenti dei provider: ciò che non misuri resta `NOT RUN`, `BLOCKED` o `UNVERIFIED`."
S3. Reconstruction verbatim: "Ricostruisci la lista delle attività davvero aperte. Per ogni candidata riporta path:line, id, stato scritto e la prova che la chiude o la supera. Non riaprire ledger storici già superati."
S4. Closure verbatim: "Chiudi le attività una alla volta con commit separati e reviewable. Esegui i test esistenti e aggiungi il test mancante quando chiudi un gap."
S5. Gate verbatim: "Gate: verifica nel repo che `agent-reach` e `bladebro` siano integrati, sondati (`scripts/doctor.mjs`, `AGENT_REACH_ENABLED=1`) e pushati. Se il gate non passa, non avviare la ricerca modelli/prezzi: ricontrolla a intervalli e aggiorna il report."
S6. Research budget verbatim: "Scegli tu un budget limitato per probe e ricerca web. Scrivilo nel report: massimo di probe per route, tetto di spesa, massimo di retry su 429."
S7. Capability axes verbatim: "almeno contesto, output massimo, livelli di effort, TTFT e latenza, risultati task-matched (Terminal-Bench 4), entitlement e quota verificati, separazione tra famiglia del writer e del reviewer, comportamento sui 429."
S8. Boundary verbatim: "Leggi soltanto i file della sessione `agent-reach`/`bladebro`. Non modificare il codice della sessione che integra `agent-reach` e `bladebro`."
S9. Final checks verbatim: "Rilancia i test e `scripts/doctor.mjs`. Verifica che ogni attività segnata come chiusa abbia un commit o una prova."

## Tasks

T1 | S1-S3 | parent inline | done | baseline verified: main clean at 6b1e913, ahead 10; A1-A9 reconstructed from ledgers and docs
T2 | S4 | parent inline | done | A1: doctor probes opt-in Agent Reach; tests 89/89 PASS
T3 | S4 | parent inline | done | A4: Playwright probe now uses /health; tests 90/90 PASS
T4 | S4 | parent inline | done | A2-A3: toolchain/playbook/source registry aligned; tests 93/93 PASS
T5 | S4 | parent inline | done | A5/A7: ledger rows closed or explicitly BLOCKED; tests 93/93 PASS
T6 | S4 | parent inline | done | A8: source index reconciles Arena/X/Reddit and D1-D6; tests 93/93 PASS
T7 | S5 | parent inline | done | origin pushed to a29761c; gate rechecked twice and FAIL; research stopped
T8 | S1,S6,S7,S9 | parent inline | done | report written; research NOT RUN because gate FAIL
T9 | S5 | parent inline | done | bladebro layer added to doctor; probe reports missing until installed/pushed

## Log

L1. User request verbatim:

## Ruolo
Sei un ingegnere senior che lavora nel repository `pi-model-fit`. Tratti i ledger in `odd/tasks/` come evidenza, non come verità: una riga `pending` può essere già chiusa da un commit successivo. Non inventi capacità, prodotti o comportamenti dei provider: ciò che non misuri resta `NOT RUN`, `BLOCKED` o `UNVERIFIED`.

## Obiettivo
Chiudi tutte le attività davvero in sospeso nel repository e pubblicale su origin. Poi attendi che il data search stack (`agent-reach` + `bladebro`) sia completo e pushato. Solo dopo riprendi la ricerca e la rianalisi di modelli e prezzi. Confronta la matrice canonica con i modelli più capaci, non solo con i più economici.

Fuori scope: modificare il codice della sessione che integra `agent-reach` e `bladebro`.

## Approccio
1. Leggi lo stato: `git status` e log, `odd/tasks/` e `odd/*/tasks`, `references/research-toolchain.md`, `references/source-index.md` e `.json`, `docs/adr/periodic-model-fit-playbook.md`, `prompts/model-fit-refresh.md`, `scripts/doctor.mjs`, `references/comparison-canon.md`. All'ultimo controllo main era pulito a `6b1e913`, 10 commit avanti a origin: verifica lo stato attuale.
2. Ricostruisci la lista delle attività davvero aperte. Per ogni candidata riporta path:line, id, stato scritto e la prova che la chiude o la supera. Non riaprire ledger storici già superati.
3. Chiudi le attività una alla volta con commit separati e reviewable. Esegui i test esistenti e aggiungi il test mancante quando chiudi un gap.
4. Fai push su origin. Se il repository usa PR, aggiorna lo stato della PR.
5. Fai il gate sul data search stack. Verifica nel repo che `agent-reach` e `bladebro` siano integrati, sondati (`scripts/doctor.mjs`, `AGENT_REACH_ENABLED=1`) e pushati. Se il gate non passa, non avviare la ricerca modelli/prezzi: resta in attesa del completamento e del push della sessione di data search. Ricontrolla a intervalli e aggiorna il report.
6. A gate passato, esegui probe live (inferenza e quota via CLIProxyAPI) e ricerca web sui provider.
7. Ricava dalle direttive del repo quali assi di capacità confrontare, oltre al costo. Considera almeno: contesto, output massimo, livelli di effort, TTFT e latenza, risultati task-matched (Terminal-Bench 4), entitlement e quota verificati, separazione tra famiglia del writer e del reviewer, comportamento sui 429. Confronta ogni candidato con `references/comparison-canon.md`, inclusi `gpt-6-sol` e `gpt-6.2-sol`.
8. Aggiorna matrice canonica, riferimenti e report datato. Commit e push.

## Vincoli
- Ogni modifica poggia su evidenza nel repo o su una probe eseguita. Una stima non è una misura.
- Scegli tu un budget limitato per probe e ricerca web. Scrivilo nel report: massimo di probe per route, tetto di spesa, massimo di retry su 429.
- Leggi soltanto i file della sessione `agent-reach`/`bladebro`. Non modificare il codice della sessione che integra `agent-reach` e `bladebro`.
- Tieni i commit piccoli e separabili.

L2. 2026-11-22: baseline verified. `git status` clean; HEAD `6b1e913`; origin/main `958a68d`; ten unpushed commits. Explorer audit closed A1-A9: open and closeable A1 doctor agent-reach, A2/A3 docs stack, A4 Playwright path, A5 ledger hygiene, A7 stale fit-runtime ledger, A8 source-index contradictions; blocked external A6 manual pager keypress and A9 Gemini 4 gateway upgrade; data-search session has agent-reach branch `e8f2c82` committed but not pushed and bladebro work uncommitted in main checkout. Gate FAIL. Research is not started.

L3. A1 closed: `scripts/doctor.mjs` now has an `agent-reach` layer gated by `AGENT_REACH_ENABLED=1`, a CLI probe, and a fallback line that names Agent Reach. `scripts/doctor.test.mjs` covers disabled, enabled, missing-binary and verdict cases. `AGENT_REACH_ENABLED=1 node scripts/doctor.mjs --layer agent-reach --json` reports state `up` with CLI evidence; full suite 89/89 PASS.


L4. A4 closed: `scripts/doctor.mjs` now probes `http://127.0.0.1:3000/health`, confirmed HTTP 200 by both curl and `doctor --layer playwright-chromium`. A test pins the endpoint. Full suite 90/90 PASS.

L5. A2-A3 closed: `references/research-toolchain.md`, `docs/adr/periodic-model-fit-playbook.md` and `references/source-index.json` now name Agent Reach, Scrape01 and the Playwright health probe consistently. New `scripts/stack-docs.test.mjs` pins the registry/docs/doctor alignment. Full suite 93/93 PASS.

L6. A5/A7 closed: stale rows in `periodic-model-fit-recommendation`, `sol-model-effort-benchmark` and `fit-runtime-audit` now point to the commits that supersede them. Heeler T4 is explicitly BLOCKED outside this repo. `git diff --check` PASS; full suite 93/93 PASS.

L7. A8 closed: `references/source-index.md` now records D1-D6 as RESOLVED or PARTIALLY RESOLVED and removes the contradiction that said Arena was unopened. Reddit remains BLOCKED by JS challenge, X remains UNCONFIRMED, and one llmbenchmark column remains UNKNOWN. Full suite 93/93 PASS.

L8. Gate readiness closed one more repo-local gap: `scripts/doctor.mjs` now probes a `bladebro` browser layer and `research-toolchain.md` documents its boundary. Live browser probe shows BrowserOS and Playwright up, Bladebro missing on PATH. Full suite 93/93 PASS. The external data-search session remains unpushed/uncommitted, so gate stays FAIL.

L9. Final report written at `reports/2026-11-22-open-work-and-gate.md`. Research and new probes are NOT RUN because the data-search gate failed: Agent Reach branch unpushed and Bladebro binary/branch missing. Full suite 93/93 PASS; doctor probes PASS for Agent Reach and Playwright, Bladebro reported missing as designed.

L10. Recheck after the user reported the data-search stack enabled: repo clean at a29761c and equal to origin/main. `AGENT_REACH_ENABLED=1 doctor --json` reports Agent Reach up, BrowserOS up, Playwright up, Chromium up, but Bladebro still `missing` on PATH. `ls-remote origin` returns no refs for `feat/agent-reach-bridge` or `feat/agent-search-bladebro-integration`; the agent-reach worktree is still ahead 5 and the data-research-stack main checkout still has uncommitted adapter files. Gate remains FAIL. Research and price reanalysis remain NOT RUN.
