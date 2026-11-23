# Feature: v0.4.0 local install and durable model indexes

Branch: main (release v0.4.0 published)

Delivery strategy: four parallel Herdr workflows, then parent synthesis, small commits, verification

## Specs

S1. "Aggiorna e installa localmente la nuova versione di P Model Fit nella directory `pi-model-fit`."
S2. "Non modificare i modelli di Open Code."
S3. "Mantieni Massimo, Deep SIC, tutte le versioni gratuite e GLM all'ultima versione, ognuno con il suo ruolo specifico."
S4. "Verifica online se ci sono nuovi rilasci per gli abbonamenti Open Eye e Gemini."
S5. "Analizza online tutti i modelli disponibili: prezzi, token, capacità, stili e tipi di abbonamento Go, Plus e Pro."
S6. "Scegli i parametri per confrontare i modelli e crea l'indice dei parametri, come hai fatto per l'indice dei sorgenti."
S7. "Crea un indice dei tipi di modelli e di abbonamenti offerti dai diversi provider."
S8. "Salva indice dei parametri, indice dei provider e tabella comparativa, così restano sempre consultabili."
S9. "Proponi nuovi modelli solo se utili, indicando quale modello sostituire in quale ruolo."
S10. "Verifica che l'installazione locale funzioni."
S11. "Usa Pi herder orchestration e delega i task a più workflow. Non puoi fare un solo workflow alla volta."
S12. "Dimmi esattamente qual è la matrice canonica attuale."

## Tasks

T1 | S1,S10,S11 | install workflow | done | commit: e8448e8 (evidence in L2)
T2 | S3,S4,S5,S9 | online model research workflow | done | commit: e8448e8 (evidence in L2)
T3 | S5,S6,S7,S8 | provider and parameter research workflow | done | commit: e8448e8 (evidence in L2)
T4 | S6,S7,S8,S12 | parent synthesis of indexes and comparison table | done | commit: e8448e8
T5 | S1,S10,S11 | independent verification | done | commit: this ledger commit | verifier PASS run f67dfaae-75f7-4d58-87bf-62128280b9be

## Log

L1. User request verbatim: "Adesso aggiorna e quindi installa localmente la nuova versione di P Model Fit, e dimmi esattamente qual è la matrice canonica attuale. Se ti è utile, potresti effettuare nuovamente una ricerca di mercato per suggerirmi i nuovi modelli se sono utili e io possono sostituire alcuni modelli in alcuni ruoli? Ovviamente devi analizzare tutti i modelli disponibili, evitando di modificare quelli di Open Code, perché io voglio Massimo, Deep SIC, tutte le versioni gratuite, GLM, ultima versione, per specifico ruolo, e anche per le sottoscrizioni che ho di Open Eye e di Gemini visionare se ci sono stati nuovi rilasci. Devi fare le comparazioni, prezzi, token, capacità e quant'altro. Analizza online. Qual è la migliore tabella comparativa rispetto a quindi quali parametri usare per comparare i modelli. Integrala come abbiamo fatto per l'indice dei sorgenti anche l'indice dei parametri. Così potrei sempre fare riferimento a questo indice per confrontare i modelli rispettivamente ai prezzi e a quanti token mettono a disposizione diversi stili e tipi di abbonamenti. Il Go, il Plus, il Pro, fatti quindi anche un indice di quali tipologia di modelli e di abbonamenti offrono i diversi provider. Li devi salvare in modo tale da avere sempre una tabella comparativa di sorgenti da cui fa riferimento. Usa Pi herder orchestration per poter delegare diversi task a diversi workflow. Non puoi fare un solo workflow alla volta."

L2. 2026-11-23: Four parallel Herdr workflows launched: baseline (scout), model research (market-researcher), provider/parameter research (researcher), local install (developer). Baseline and install completed. Model and provider research timed out on the first broad prompts, then completed with narrowed prompts limited to two passes per family and one web check per provider.

L3. 2026-11-23: v0.4.0 installed globally for Pi at /root/.agents/skills/pi-model-fit from a clean git archive of the release tag, then reinstalled from commit e8448e8 so the installed copy contains the new indexes. Installed focused test PASS; inventory and matrix commands exit 0. No OpenCode route, alias, ha.json, auth.json or provider config changed.

L4. 2026-11-23: Added parameter-index.json/.md, provider-index.json/.md and comparison-table.md, with scripts/indexes.test.mjs. Test first observed RED 3/3, then GREEN 3/3; full suite 106/106 PASS; git diff --check PASS; GGA CODE REVIEW PASSED. Commit e8448e8. Slice boundary recorded: 682 authored changed lines in one documentation work unit.

L5. 2026-11-23: Independent verifier returned PASS 7/7 (run f67dfaae-75f7-4d58-87bf-62128280b9be): suite, JSON schema, installed files, installed commands, unchanged canonical routes, commit evidence and clean scope all confirmed. No live inference probe was authorized; all model recommendations remain document-based.
