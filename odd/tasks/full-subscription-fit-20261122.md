# Feature: full subscription-aware model fit 2026-11-22
Branch: main
Delivery strategy: run the existing fit stack, add the plan-first directive, update evidence and canonical matrix, then apply the approved configuration and produce a dated report
Test runner: `node --test scripts/*.test.mjs`, `bash check-config.sh` in dotenv, `git diff --check`, plus readback of live alias resolution
Risk: item 3 (canonical model/alias contracts and provider plan attribution are consumed by workflows and GGA)

## Specs

S1. Original request verbatim: "Esegui finalmente il Pimo del fit per analizzare nuovamente la ricerca generale secondo tutti i sottoscrizioni disponibili da Cele Proxy Api e Open Code."

S2. OpenCode policy verbatim: "Open code prevalentemente deve usare sempre DeepSeek, 4.1 Flash, L Pro e tutti i modelli gratuiti." Interpretation recorded: OpenCode Go must favor `deepseek-v4.1-flash`, `deepseek-v4-pro` ("L Pro") and every free OpenCode Go model, subject to capability and quota evidence.

S3. Subscription priority verbatim: "Dai priorità ai modelli delle sottoscrizioni che vedo in Celli Proxy API." Interpretation: CLIProxyAPI routes are primary when catalog, entitlement and inferred availability support them; direct `opencode-go` remains allowed for long-output and free-model cases.

S4. Quota verification verbatim: "Verifica che ogni modello scelto rientri nelle mie quote settimanali, in base ai piani sottoscritti." Published dollar ceilings may be converted only through the repository's documented 5h/week/month factors; opaque plans stay `UNKNOWN`, never invented.

S5. Plan comparison verbatim: "Confronta i piani dei diversi provider e scegli con cura il miglior modello ed effort tra quelli disponibili in Celli Proxy API e Open Code."

S6. Feedback and rollback verbatim: "Aggiornare correttamente il modello, quasi sembra l'ultima versione, però se gli utenti dicono che è meno capace, si ritorna alla versione precedente di quel modello e al rispettivo effort consigliato."

S7. Vekexasia comparison verbatim: "Fai un'analisi dei modelli utilizzati, ad esempio, da Vex Asia, però devono combaciare rispetto alle mie quote settimanali disponibili in base ai miei piani sottoscritti." Interpretation: research vekexasia's published/documented model choices and compare them with local quotas; mark UNKNOWN where no public evidence exists.

S8. Directive verbatim: "deve avere la direttiva in primo del fit di comparare i diversi piani dei diversi provider e scegliere in maniera oculata rispetto a quale piano attualmente disponibile e visualizzato da Celli Proxy API e da Open Code, quale miglior modello ed effort utilizzare."

S9. Output requirements: updated configuration plus a report with a comparison table (model, provider, plan, weekly quota, indices, prices, tokens, feedback, suggested effort), choices and rollbacks with reasons, sources with URL and date, and unverified items.

S10. Evidence rules from SKILL.md and playbook: keep catalog-listed, Pi-listed, entitled, inference-verified and quota-verified separate; use official sources before social signals; weak social feedback cannot alone decide a route; stale measurements cannot drive a change.

## Tasks

T1 | S1-S10 | parent inline | done | open ODD ledger before first write and map the fit stack
T2 | S1,S3-S5 | parent inline | in_progress | run local fit stack: doctor, preflight, inventory, plan, quota, usage, catalog, matrix, opencode-go and CLIProxyAPI catalogs
T3 | S3,S6,S7,S10 | delegated researcher + parent | done | official sources, feedback, version regressions and vekexasia research saved in source index and report
T4 | S8 | parent inline | done | plan-first directive added to SKILL.md, prompt and installed copy; hashes identical
T5 | S2-S7 | parent inline + verifier | done | DeepSeek flash/pro and free fallback choices, Gemini control route and GPT/Gemini rollbacks recorded in canon and allowances
T6 | S2-S5 | parent inline + verifier | done | alias map, HA fallbacks, checkers and REVIEW_RULES applied in canonical and live config
T7 | S9 | parent inline | done | reports/2026-11-22-subscription-fit.md written with full comparison table and sources
T8 | S1-S10 | parent inline | done | final tests passed; GGA PASS on pi-model-fit 53206bf and dotenv 606d189; RDD assessment recorded in L7

## Log

L1. User request verbatim:

Esegui finalmente il Pimo del fit per analizzare nuovamente la ricerca generale secondo tutti i sottoscrizioni disponibili da Cele Proxy Api e Open Code. Open code prevalentemente deve usare sempre DeepSeek, 4.1 Flash, L Pro e tutti i modelli gratuiti. E poi devi scandagliare online quali sono i modelli attualmente disponibili e funzionali facendo sempre comparazione, indici, prezzi, token, feedback. per utilizzare anche e in maniera primaria i modelli delle mie sottoscrizioni che vedo in Cell di Proxy Api e soprattutto Aggiornare correttamente il modello, quasi sembra l'ultima versione, però se gli utenti dicono che è meno capace, si ritorna alla versione precedente di quel modello e al rispettivo effort consigliato. Fai un'analisi dei modelli utilizzati, ad esempio, da Vex Asia, però devono combaciare rispetto alle mie quote settimanali disponibili in base ai miei piani sottoscritti, e quindi devi avere la direttiva in primo del fit di comparare i diversi piani dei diversi provider e scegliere in maniera oculata rispetto a quale piano attualmente disponibile e visualizzato da Celli Proxy API e da Open Code, quale miglior modello ed effort utilizzare.

L2. Structured objective verbatim from the same turn: "Esegui di nuovo il Pimo del fit: analizza la ricerca generale su tutte le sottoscrizioni disponibili in CLIProxyAPI e Open Code. Aggiorna la scelta dei modelli e dell'effort in base ai risultati."

L3. 2026-11-22: repository clean at `07587b3` on main. Fit entrypoints and config surfaces mapped. The fit stack can read plan names and published OpenCode Go dollar ceilings, but remaining live allowance for opaque plans is not published. OpenCode Go free routes that pass the 32K output floor include native `beam-free`, `hy4-flash-free`, `iceman-contributor-free`, `longcat-2.5-free`; gateway copies of `beam-free` and `iceman-contributor-free` expose only 16.4K output. No source or live configuration was changed before this ledger.

L4. 2026-11-22: full stack executed. `doctor` verdict `full`; 103/103 pi-model-fit tests; gateway sync wrote 37 models and 27 price matches in `references/gateway-sync/2026-11-22/`; `plan.mjs` reported `openai plus`, `anthropic unknown`; usage last 30 days reported `opencode-go` `0.71/57.50` USD week and `15.03/115.00` USD month over all Go models. `drift.mjs` reported one known drift: `openai-codex/gpt-6.1-sol` context 272000 -> 500000. Direct `cliproxyapi-catalog.mjs` failed on one malformed raw entry, while `cliproxyapi-sync.mjs` normalized all 37 rows; the normalized catalog was used for decisions.

L5. 2026-11-22: online evidence added with access date 2026-11-22: DeepSeek and OpenCode official pricing/plan docs, Google pricing/model docs, OpenAI model docs, Anthropic model-ID snapshot behavior, CLIProxyAPI user/management API docs, Codex issue 62195, eesel 6.2 Sol review, The New Stack Astra report, Google Argon forum, Reddit Opus 5.5 thread, X/HN feedback and vekexasia docs. `references/model-observations.json` stayed unchanged because the new comparative facts do not fit its numeric schema without invention. `.gga` remains on `kilo:cliproxyapi/gpt-6-sol:high` as reviewer fallback and was not changed.

L6. 2026-11-22: configuration applied. Alias map: `developer`, `tests-expert`, `scout` -> `opencode-go/deepseek-v4.1-flash:high`; `architect`, `debugger`, `release`, `sre` -> `opencode-go/deepseek-v4-pro:high`; `reviewer`, `oracle`, `security`, `verifier` -> `cliproxyapi/gemini-3.8-flash-high`. Free OpenCode routes added as trailing HA fallbacks in development, testing, research, scout and summary; never as automatic primaries and never in reviewer group. `opencode-go/deepseek-v4-pro` was also added to the reviewer HA example after the Gemini primary because `architect` binds to reviewer group and check-config requires coverage with a fallback. Dotenv `check-config.sh`, `tests/medium-effort-policy.test.mjs` and `REVIEW_RULES.md` were aligned. GGA first rejected the scout HA order and then the gateway scout fallback; both were fixed so the direct `opencode-go/deepseek-v4.1-flash` is first and `cliproxyapi/go/deepseek-v4.1-flash` follows. Verification: `bash check-config.sh` PASS, dotenv focused tests 28/28, pi-model-fit 103/103 after updating `scripts/report.test.mjs` to the new primary route, both `git diff --check` PASS. Live HA non-group and credential shape hashes unchanged.

L7. 2026-11-22: work-unit commits passed GGA: pi-model-fit `53206bf` (directive, gateway sync, plan allowances, source index, canon, report, ledger) and dotenv `606d189` (alias matrix, HA fallbacks, checkers and REVIEW_RULES). No push was requested or performed in this task. Pre-existing dotenv uncommitted fixes in `setup_env.sh` and `model-preflight*` were deliberately excluded from these commits.
