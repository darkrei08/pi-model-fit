# Feature: periodic model and effort recommendation system
Branch: main (local work-unit commits only; no push/PR requested)
Delivery strategy: playbook plus deterministic recommendation script; proposal only, never writes canonical files
Test runner: `node --test scripts/*.test.mjs` and two identical script executions compared by output hash

## Specs

S1. Objective verbatim: "Costruisci la soluzione migliore per decidere, ogni settimana o ogni mese, quali modelli e quale effort usare per i ruoli pi ext roles e per gli alias nel workflow extensible. La scelta si basa su parametri, benchmark, prezzi e feedback degli utenti online, sui social e sui profili ufficiali dei provider."
S2. Artefacts verbatim: "Un playbook in Markdown che descrive la procedura periodica, il peso delle fonti e i criteri di scelta." and "Uno script eseguibile che rigenera la raccomandazione da solo: report, tabella modelli × effort, proposta di diff per la matrice canonica e per la mappa ruoli ↔ alias."
S3. Reading order verbatim: "Leggi per primo il source index, poi la matrice canonica dei modelli, la mappa ruoli ↔ alias del workflow extensible, la skill lwla.kiq, lo stack di ricerca (agent reach e bladebro, ultime integrazioni nella pipeline di ricerca) e wayfinder."
S4. Contradictions verbatim: "Risolvi le contraddizioni D1-D6 nella stessa sessione, con una verifica mirata per ciascuna. Registra per ogni voce: stato, fonte usata, data di accesso, azione proposta." Assumption: `lwla.kiq` and `bladebro` are unavailable here; this is recorded, not invented around.
S5. Sources verbatim: "Estendi la lista degli stack e delle fonti con ricerche live via agent reach e bladebro. Includi i feedback degli utenti e i segnali social (X, Reddit, forum) con un peso esplicito e più basso delle fonti ufficiali."
S6. Method verbatim: "Ricostruisci la lista di stack e la mappa ruoli ↔ alias come con wayfinder. Ogni lavoro è propedeutico al successivo: chiudi un passaggio prima di aprire il prossimo."
S7. Safety verbatim: "Lo script produce solo una proposta di matrice canonica e di mappa. Non scrive mai sui file canonici." and "Applicare la proposta resta un'azione manuale dell'utente, con il comando dedicato di pi.model fit." and "Il processo parte solo da un comando manuale: niente cron, niente systemd."
S8. Provenance verbatim: "Ogni valore porta fonte e data di accesso. Dichiara sempre se un limite di contesto è un limite di route Pi/CLIProxyAPI o un limite API del vendor." and "Etichetta i segnali social come deboli, sia in tabella sia nel report."
S9. Verification verbatim: "Esegui lo script e controlla che l'output sia leggibile e ripetibile." and "Controlla con git status che il diff proposto sia applicabile e che i file canonici siano invariati." and "Passa la review GGA/gentle già configurata."

## Tasks

T1 | S1-S3 | parent inline | done | read source indexes, canon, alias map, tool stack and wayfinder
T2 | S4 | delegated researcher + parent | done | D1-D6 verified; local `pi --list-models` rechecked D1
T3 | S1-S8 | parent inline | done | playbook, generator and tests committed in 6b1e913
T4 | S9 | parent inline | done | script executed, determinism PASS, patch dry-run PASS; 6b1e913
T5 | S7,S9 | parent inline | done | GGA PASS, assess under_budget, report generated; 6b1e913

## Log

L1. User request verbatim (first message): "## Ruolo Sei un ingegnere senior che lavora nel repository pi-model-fit. Estendi i processi e gli strumenti già presenti nel repo e non li aggiri. Rispetti AGENTS.md e il flusso di review GGA/gentle già attivo. ## Obiettivo Costruisci la soluzione migliore per decidere, ogni settimana o ogni mese, quali modelli e quale effort usare per i ruoli pi ext roles e per gli alias nel workflow extensible. La scelta si basa su parametri, benchmark, prezzi e feedback degli utenti online, sui social e sui profili ufficiali dei provider."

L2. User request verbatim (second message): "## Obiettivo Costruisci il processo periodico (settimanale o mensile) per scegliere quali modelli e quale effort usare per i ruoli pi ext roles e per gli alias del workflow extensible. La scelta si basa su parametri, benchmark, prezzi e feedback degli utenti online, social e profili ufficiali dei provider. Produci due artefatti: un playbook Markdown con procedura, peso delle fonti e criteri di scelta; uno script eseguibile che rigenera da solo report, tabella modelli × effort e proposta di diff per la matrice canonica e la mappa ruoli ↔ alias."

L3. 2026-11-21: reading order completed. `lwla.kiq` and `bladebro` are not installed; `agent-reach` is installed at `/root/.local/bin/agent-reach` but gated by `AGENT_REACH_ENABLED=1` and never probed by `scripts/doctor.mjs`; wayfinder and the canonical alias map at `/root/.pi/agent/pi-ext-roles/settings.json` are available. The interactive command is `/pi-model-fit` (`extensions/pi-model-fit.ts:139`); applying a proposal remains manual.

L4. 2026-11-21: D1 resolved as route-limit vs vendor-limit and rechecked locally: `pi --list-models` reports `gpt-6-sol 272K/128K`, `gpt-6.1-sol 500K/128K`, `claude-sonnet-4-6 200K/64K`, `claude-opus-4-6-thinking 200K/64K` while vendor docs report 1.05M/128K for GPT and 1M/128K for Claude. D2 resolved as pricing tier: Standard $0.10/$0.50, Batch/Flex $0.05/$0.25, Fast $0.20/$1.00, >272K input 2x/1.5x. D3 resolved with index v5.0.1: 55 and 28 reproduce, 44 must be added for gpt-6-sol, older-index cells need re-capture. D4 partially resolved: llmbenchmark board 2026-11-21 has 79.9 overall / 83.1 coding for gpt-6.2-sol and 70.1 overall / 56.7 coding for DeepSeek V4.1 Flash; the stored key `overallVibeCoding 83.2` actually tracks coding, and one board column remains unidentified. D5 resolved: BrowserOS must clear a cookie dialog, then `License Open Source` chip is present and rows are open-weights only. D6 resolved: the three OpenCode URLs render identical 17,806-character bodies; pin `https://opencode.ai/docs/console/go/`. All outcomes are recorded in `references/contradiction-resolutions/2026-11-21.json`; canonical files are untouched.

L5. Script executed with `node scripts/recommend-periodic.mjs --weekly --date 2026-11-21`: exit 0, outputs `reports/2026-11-21-periodic-recommendation.{md,json,diff}` (20,222 / 17,714 / 69,911 bytes). Full suite 86/86 PASS. Determinism test PASS on two temp output dirs. `patch --dry-run -p1` on the generated diff succeeded for both canonical matrix and alias map. `git status` shows only new artifacts, with `references/comparison-canon.md`, `references/model-observations.json`, `references/plan-allowances.json` and live role settings unchanged.

L6. GGA review rejected the first candidate for three reasons: playbook location, missing reviewer/writer independence check, and a scout row whose explanation still said "unchanged" after the route changed. Playbook moved to `docs/adr/periodic-model-fit-playbook.md` per repository domain-doc rule. Script now selects a reviewer/oracle/security candidate with a different model from the writer model and records the independence status; it also rewrites the scout explanation in the proposed canon diff. Regenerated outputs: 86/86 tests PASS, patch dry-run PASS, canonical files unchanged.

L7. Second GGA review found four additional defects: grouped canon rows were only partially rewritten, independence compared model ids instead of families, rubric reuse was computed from assigned type instead of role membership, and a newer report date could present stale measurements as fresh. Script now rebuilds the whole section 3 decision table, selects reviewer/oracle/security candidates from a different model family than the writer, computes rubric reuse from RUBRIC_ROLES, and marks non-measurement dates STALE while keeping current routes. Regenerated outputs: 86/86 tests PASS, patch dry-run PASS, canonical files unchanged. Reviewer proposal is now `gpt-6.1-terra:xhigh` against writer family `luna`.
