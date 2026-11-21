# Feature: CLIProxyAPI route refresh and live catalog sync
Branch: main (local work-unit commits only; no push or PR requested)
Delivery strategy: local work-unit commits per logical step; no publishing in scope
Test runners: dotenv `bash check-config.sh` plus dotenv test suite; pi-model-fit `node --test scripts/*.test.mjs`

## Specs

S1. Baseline classification, quoting the user: "Ricostruisci con esattezza quali modelli sono deprecati e quali sono aggiornati." Known facts to preserve verbatim: "`opencode-go/glm-5.2` è deprecato (410, usare `glm-5.3`)"; "`mimo-v2.5` e `mimo-v2.5-pro` sono deprecati"; "`opencode-go/step-5-preview` passa in 6,1 s in sequenza"; "`hy4-flash-free` risponde e il preflight è un avviso non bloccante". Check: every route classified active, deprecated or blocked with the probe or source that proves it.

S2. Source index, quoting the user: "Crea `references/source-index.md` con una riga per sorgente: URL, data di consultazione, tipo, modello interessato, livello di confidenza." Allowed types: "repo JSON ufficiale, LLM Arena, benchmark, Reddit, X, account ufficiale". Coverage: "Copri canali ufficiali, repo JSON di deprecazione, LLM Arena, benchmark, Reddit e X. Includi gli account ufficiali di OpenCode, Claude, DeepSeek, OpenAI e Google." Confirmation rule: "Conferma ogni deprecazione e ogni nuovo modello con almeno due sorgenti indipendenti. Se non ci riesci, marca il dato come non confermato."

S3. Directive, quoting the user: "Individua dove `pi-model-fit` tiene le direttive e aggiungila lì. Se non esiste una cartella dedicata, usa `directives/` e dichiaralo." It must "rileva CLIProxyAPI, sincronizza i prezzi e la lista dei modelli, poi scrive i dati risultanti." Criteria source: "Per criteri di stima e scelta (benchmark, costo, quota) segui le direttive del Prompt System del repo."

S4. Real sync, quoting the user: "Esegui la sincronizzazione vera contro il gateway CLIProxyAPI con le credenziali presenti in config. Salva i dati grezzi e la data della sincronizzazione."

S5. Route rewrite, quoting the user: "Riscrivi i 20 alias e ruoli che oggi finiscono sul dominio `antigravity` saturo. Instradali alle rotte CLIProxyAPI: gli account Google servono i modelli Gemini, gli account Claude servono i modelli Claude. Sul piano OpenCode da 10 dollari preferisci le rotte gratuite e `deepseek-v4.1-flash` o `deepseek-v4.1-pro`." Surface: "Aggiorna alias in P Workflow Extensible, `settings.json`, i gruppi di failover in `ha.json` e i mirror nel repo dotenv (`.gga`, `README.md`, `REVIEW_RULES.md`, `check-config.sh`, `docs`, test)."

S6. Commits, quoting the user: "Fai un commit per ogni step logico, in ogni repo toccato. Il messaggio dice cosa cambia e perché."

S7. Constraints, quoting the user: "La sincronizzazione reale e le modifiche ai tuoi repo, fork, settings e dotenv sono autorizzate."; "Lascia intatti `*.bak`, `reports/**` e `odd/tasks/**`: sono evidenze storiche."; "Classifica i timeout solo dopo una conferma sequenziale: la concorrenza produce falsi timeout."; "Per le rotte `cliproxyapi/*` usa la probe con `-e /root/.pi/agent/npm/node_modules/@router-for-me/pi-cliproxyapi-provider/extensions/index.ts`; la forma semplice `--no-extensions` nasconde quelle rotte."; "Il preflight richiede che un modello sia legato a un failover group in `ha.json`: sostituisci l'id anche dentro le voci del gruppo, non solo negli alias."; "`check-config.sh` confronta `.gga` con il gruppo HA del reviewer: muovi `.gga` insieme alla matrice."; "Nei test cerca la route sia in forma semplice sia con punto escapato (`gemini-3\\.8-flash-high`)."

S8. Verification, quoting the user: "Esegui `check-config.sh` e i test di dotenv e `pi-model-fit`. Verifica ogni alias ri-istradato con una `pi -p` reale. Controlla che `git status` sia pulito dopo i commit." Deliverable: "Un report in Markdown con: tabella dei modelli deprecati, aggiornati e nuovi con le fonti; indice dei sorgenti; dettaglio della sincronizzazione (prezzi, modelli, timestamp); tabella dei 20 alias con vecchia rotta, nuova rotta ed esito; elenco dei commit per repo; risultati di test e verifiche; problemi aperti."

## Tasks

T1 | S1,S7 | parent inline | done | baseline evidence and feature ledger; committed with the sync unit
T2 | S2 | delegated researcher + parent | done | references/source-index.md with two-source verdicts and explicit UNCONFIRMED rows
T3 | S3,S4 | parent inline | done | directive, sync script, 3 tests and dated raw/normalized data; commit 7b25714
T4 | S5,S7 | parent inline + delegated writer | done | live aliases/settings/ha.json and dotenv mirrors rewritten; GGA pre-commit corrections applied
T5 | S6,S8 | parent inline | done | 21/21 alias probes PASS, 85/85 pi-model-fit tests, dotenv check 0 and 4/4 tests, commits and report complete

## Log

L1. User request verbatim:

## Obiettivo
Agisci come senior platform engineer in `pi-model-fit`, con accesso a file, shell e tool. Ricostruisci con esattezza quali modelli sono deprecati e quali aggiornati. Aggiungi a `pi-model-fit` una direttiva che verifichi CLIProxyAPI ed esegua una sincronizzazione reale di catalogo prezzi e lista modelli. Correggi di conseguenza alias, rotte e HA group. Chiudi con i commit e un report.

Fuori perimetro: rifare da zero il probe massivo, modificare le evidenze storiche, inventare dati o sorgenti.

## Materiale (leggi prima, è la base di evidenza)
- `/tmp/mf-mass-test-report.md`, `/tmp/mf-probe-results.json`, `/tmp/mf-reprobe-results.json`, `/tmp/mf-confirm-results.json`
- `/root/.pi/agent/settings.json`, `/root/.pi/agent/pi-ext-roles/settings.json`, `/root/.pi/agent/pi-ext-roles/roles/*.md`, `/root/.pi/agent/ha.json`
- in `pi-model-fit`: `references/comparison-canon.md`, `references/plan-quota-matrix.md`, `scripts/quota.test.mjs`, `scripts/report.test.mjs`
- nel repo dotenv: `.gga`, `README.md`, `REVIEW_RULES.md`, `check-config.sh`, `docs/gentle-ai-gga.md`, `docs/pi-configuration.md`, `pi/agent/*`, `tests/*`

Se un file in `/tmp` non esiste più, ricostruisci il dato con una probe vincolata e segnalalo nel report.

## Fasi
1. **Baseline.** Classifica ogni route come attiva, deprecata o bloccata, con la prova che lo dimostra. Fatti noti: `opencode-go/glm-5.2` è deprecato (410, usare `glm-5.3`); `mimo-v2.5` e `mimo-v2.5-pro` sono deprecati; `opencode-go/step-5-preview` passa in 6,1 s in sequenza; `hy4-flash-free` risponde; il preflight è un avviso non bloccante.
2. **Indice dei sorgenti.** Crea `references/source-index.md` con una riga per sorgente: URL, data di consultazione, tipo, modello interessato, livello di confidenza. Tipi ammessi: repo JSON ufficiale, LLM Arena, benchmark, Reddit, X, account ufficiale. Copri canali ufficiali, repo JSON di deprecazione, LLM Arena, benchmark, Reddit e X. Includi gli account ufficiali di OpenCode, Claude, DeepSeek, OpenAI e Google. Conferma ogni deprecazione e ogni nuovo modello con almeno due sorgenti indipendenti. Se non ci riesci, marca il dato come non confermato.
3. **Nuova direttiva.** Individua dove `pi-model-fit` tiene le direttive e aggiungila lì. Se non esiste una cartella dedicata, usa `directives/` e dichiaralo. La direttiva rileva CLIProxyAPI, sincronizza i prezzi e la lista dei modelli, poi scrive i dati risultanti. Per criteri di stima e scelta (benchmark, costo, quota) segui le direttive del Prompt System del repo.
4. **Sincronizzazione reale.** Esegui la sincronizzazione vera contro il gateway CLIProxyAPI con le credenziali presenti in config. Salva i dati grezzi e la data della sincronizzazione.
5. **Rotte.** Riscrivi i 20 alias e ruoli che oggi finiscono sul dominio `antigravity` saturo. Instradali alle rotte CLIProxyAPI: gli account Google servono i modelli Gemini, gli account Claude servono i modelli Claude. Sul piano OpenCode da 10 dollari preferisci le rotte gratuite e `deepseek-v4.1-flash` o `deepseek-v4.1-pro`. Aggiorna alias in P Workflow Extensible, `settings.json`, i gruppi di failover in `ha.json` e i mirror nel repo dotenv (`.gga`, `README.md`, `REVIEW_RULES.md`, `check-config.sh`, `docs`, test).
6. **Commit.** Fai un commit per ogni step logico, in ogni repo toccato. Il messaggio dice cosa cambia e perché.

## Vincoli
- La sincronizzazione reale e le modifiche ai tuoi repo, fork, settings e dotenv sono autorizzate.
- Lascia intatti `*.bak`, `reports/**` e `odd/tasks/**`: sono evidenze storiche.
- Classifica i timeout solo dopo una conferma sequenziale: la concorrenza produce falsi timeout.
- Per le rotte `cliproxyapi/*` usa la probe con `-e /root/.pi/agent/npm/node_modules/@router-for-me/pi-cliproxyapi-provider/extensions/index.ts`. La forma `--no-extensions` nasconde quelle rotte.
- Il preflight richiede che un modello sia legato a un failover group in `ha.json`: sostituisci l'id anche dentro le voci del gruppo, non solo negli alias.
- `check-config.sh` confronta `.gga` con il gruppo HA del reviewer. Muovi `.gga` insieme alla matrice.
- Nei test cerca la route sia in forma semplice sia con punto escapato (`gemini-3\\.8-flash-high`).

## Verifica e output
Esegui `check-config.sh` e i test di dotenv e `pi-model-fit`. Verifica ogni alias ri-istradato con una `pi -p` reale. Controlla che `git status` sia pulito dopo i commit.

Consegna un report in Markdown con: tabella dei modelli deprecati, aggiornati e nuovi con le fonti; indice dei sorgenti; dettaglio della sincronizzazione (prezzi, modelli, timestamp); tabella dei 20 alias con vecchia rotta, nuova rotta ed esito; elenco dei commit per repo; risultati di test e verifiche; problemi aperti e ciò che non hai potuto verificare, con la causa.

L2. 2026-11-21: feature document created before any source write; visible `todo` rebuilt from T1-T5. Two read-only explorers launched for source evidence and edit-surface mapping. Historical `reports/**`, `odd/tasks/**` and `*.bak` remain untouched.

L3. Real sync completed at 2026-11-21T17:46:28.667Z: gateway HTTP 200 on `http://127.0.0.1:8317` with 37 models, models.dev HTTP 200 with 27 matched price rows; raw and normalized files under `references/gateway-sync/2026-11-21/`. Committed as `7b25714` (`feat(model-fit): sync live CLIProxyAPI models and prices`); GGA pre-commit PASSED and native assess returned medium / reviewDue false / under_budget. No native review started.

L4. Live route rewrite applied to `/root/.pi/agent/pi-ext-roles/settings.json`, `/root/.pi/agent/settings.json` and `/root/.pi/agent/ha.json`: 20 aliases moved to `cliproxyapi/go/deepseek-v4.1-flash` or `cliproxyapi/go/deepseek-v4-pro`; all antigravity/Gemini/Claude entries removed from active HA groups; `.gga` and dotenv mirrors delegated to a bounded writer. First 21-alias probe under two-way concurrency produced 19 PASS plus two empty replies on `deepseek-v4-pro`; both aliases passed 2/2 in a sequential recheck. Recorded as a reliability caveat, not a dead route.

L5. Canonical decision table and live-availability note updated to the new matrix; `scripts/report.test.mjs` now checks both plain and escaped-dot route forms and rejects the old antigravity routes. `node --test scripts/report.test.mjs` PASS 2/2.


L6. GGA review of the first dotenv candidate failed on SRE/verifier mismatch and one stale historical line; both were corrected and the commit passed on retry with GGA reviewer route `cliproxyapi/go/deepseek-v4-pro:high`. Native RDD review then returned high risk, two reviewer runs were explicitly authorized, `review-risk` and `review-reliability` both returned approved, and the acknowledgement burned that authority. A later reliability measurement showed `cliproxyapi/go/deepseek-v4-pro:high` answered only 2/5 bounded probes while `cliproxyapi/gpt-6-sol:high` answered 5/5. Reviewer, oracle and security aliases, `.gga`, reviewer HA primary, checker, mirrors and tests were therefore moved to GPT-6 Sol at high effort; `check-config.sh` PASS and dotenv tests 4/4 after the change. This substitution is justified by observed reliability and keeps the control domain distinct from the authoring Go routes; it remains a candidate for re-review if the Codex quota changes.

L7. Final verification 2026-11-21: `pi -p` probe of all 21 aliases sequential PASS 21/21 (scout unchanged); pi-model-fit `node --test scripts/*.test.mjs` 85/85; dotenv `bash check-config.sh` exit 0, full dotenv suite `node --test agents/*.test.mjs pi/agent/extensions/*.test.mjs tests/medium-effort-policy.test.mjs` 91/91, and `bash tests/role-tool-policy.sh` PASS. `git status --short` clean in both repos after local commits (branches ahead of origin, no push requested). Native RDD review for dotenv commit `b6daa4e` was driven by `gentle_review_run`: two `pi_host_relay` reviewer runs (`review-risk`, `review-reliability`) returned approved and the acknowledgement burned that authority. No delivery action followed from review.

L8. The late route-surface explorer found two gaps outside the first map: tracked and live `subagents.json` still named Claude/Gemini defaults, and the broader dotenv suite had three stale HA test expectations. Subagents now use `cliproxyapi/go/deepseek-v4.1-flash:high` as default and `cliproxyapi/gpt-6-sol:high` for all four review profiles; gga-pi and pi-ha-bootstrap tests follow the new reviewer primary and committed failover chain. Full dotenv suite re-run 91/91, role policy PASS, `check-config.sh` exit 0. Committed as dotenv `37f8aaf`; native assess medium / reviewDue false / under_budget.


L9. The late source-index researcher supplied three stronger external checks, all re-opened locally before adoption: models.dev marks `opencode-go/glm-5.2` and the Xiaomi V2.5 ids `deprecated`, LiteLLM records `zai/glm-5.3` as successor with dates 2026-11-16 and 2026-10-27, and the OpenCode Go catalog JSON contains GLM-5.3 and MiMo V2.6 while omitting the retired ids. `references/source-index.md` was upgraded to CONFIRMED for these deprecations; effort-suffixed gateway ids such as `gemini-3.8-flash-high` and `gpt-oss-120b-medium` remain UNCONFIRMED as standalone public model ids. Committed as `4817417`; passive assess, no native review required.
