# pi-model-fit runtime audit and recurring refresh follow-up
Read through `## Log` before acting. This feature extends the committed source index with a bounded audit of CLIProxyAPI-only routing, local Pi tooling, dotenv synchronization, and the iOS Healer task-list issue. It must not apply machine-wide upgrades or publish changes without evidence and explicit delivery scope.

## Specs

S1. "Aggiorna Pmodelfit nella directory `pi-model-fit`. Crea un file indicizzato per gli aggiornamenti ricorrenti dei prezzi."

S2. "Usa solo i modelli associati tramite CLI, Proxy, api. Non usare direttamente i provider OpenAI, Codex, Clode, Antigraviti."

S3. "Considera l’errore `auth_unavailable` con `gemini-3.8-flash-high`, `429`, `RESOURCE_EXHAUSTED` e l’aggiornamento Pi 1.6.0 (`pi update`)."

S4. "Usa sempre Stack, Agent Reach e tutte le skill di ricerca installate."

S5. "Aggiorna i modelli secondo la nuova matrice canonica."

S6. "Sostituisci modelli meno utili solo con alternative migliori, più efficienti e a costo equivalente."

S7. "Mantieni il modello precedente quando il feedback degli utenti lo giustifica."

S8. "Esegui commit separati, molte review tramite P-Workflow Extensible e test pertinenti."

S9. "Valuta con attenzione aggiornamenti di estensioni, skill, software e `agent.md`."

S10. "Apri nuove sessioni di Piagent e un altro work 3 per audit specifici."

S11. "Analizza da terminale l’elenco task dell’applicazione iOS Healer e il problema di scorrimento verticale."

S12. "Verifica piatelier, gente la i e le impostazioni del mio dot env."

S13. "Se necessario, crea un work tree nel mio fork, applica test, commit, push e nuova PR."

S14. "Non inventare fonti o dati. Segnala ogni informazione non verificabile."

## Tasks

T1 (S1-S4,S14): Reconcile source index, worktree, model matrix and prior evidence. Status: done, superseded by route refresh and source-index commits 7b25714/bd08cae.
T2 (S2-S7,S14): Recheck CLIProxyAPI catalog, Gemini failure class and route candidates. Status: done, superseded by mass probe and periodic recommendation work; commits 0978d1b/6b1e913.
T3 (S8,S9,S12): Audit Pi/runtime/skills/dotenv consistency. Status: done at audit scope, superseded by route refresh; commit 7b25714.
T4 (S10-S13): iOS Healer scroll audit. Status: BLOCKED in this repository; target belongs to Heeler repo and is out of scope here. See L3.
T5 (S5-S8,S14): Apply verified fit/matrix changes. Status: done, superseded by 7b25714 and 0978d1b; no unverified changes applied.
T6 (S8,S14): Final reviews, tests, status and unknowns. Status: done for superseded scope; evidence in route-refresh and periodic ledgers, commits 7b25714/6b1e913.

## Log

L1. 2026-11-21: "Aggiorna Pmodelfit nella directory `pi-model-fit`. Crea un file indicizzato per gli aggiornamenti ricorrenti dei prezzi."
L2. 2026-11-21: User expanded the request to CLIProxyAPI-only model routing, current matrix evaluation, P-Workflow reviews, Pi/runtime audits, dotenv and AGENTS.md inspection, and an iOS Healer task-list scroll audit. No machine-wide upgrade, push, or PR is assumed until the named target and evidence are verified.

L3. 2026-11-22 ledger closure: T1-T3 and T5-T6 are superseded by later commits named in each task row. T4 stays BLOCKED in this repository because the iOS Heeler target is outside pi-model-fit; no claim of completion is made for it.
