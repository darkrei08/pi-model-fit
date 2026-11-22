# Feature: cross-provider reviewer and verified research provenance
Branch: main (push authorized)
Delivery strategy: workflow roles in sequence: researcher, architect, developer, reviewer; small reviewable commits
Test runner: `node --test scripts/*.test.mjs`, `node scripts/doctor.mjs --json`

## Specs

S1. User correction verbatim: "Tutto sbagliato comeokta la eicerca usatontuttomlo stack data search stack con anche agent reach e bladebro ao che funzioannoa nche lroor e sopristto vorrei avwre modelli ed alisi e ruolu il cui reviwer sia altro mdoello per vaere comaorazione logica con altro soggetto come fa vekexasia lo stesosmroovider per ruolo crea solo erori ci sece sempre un llm opposto".
S2. User objective verbatim: "Usa tutto il data search stack nella ricerca, includendo agent reach e bladebro, e verifica che funzionino anche loro."
S3. User objective verbatim: "Prevedi modelli, analisi e ruoli, con un reviewer che è un altro modello."
S4. User objective verbatim: "Fai la comparazione logica con un altro soggetto, come fa vekexasia."
S5. User constraint verbatim: "Non usare lo stesso provider per ruolo e reviewer: serve sempre un LLM opposto."
S6. User constraint verbatim: "Lo stesso provider per ruolo crea solo errori."
S7. User constraint verbatim: "Il reviewer corregge le modifiche proposte."
S8. User constraint verbatim: "Usa un workflow extensible, con il rispettivo ruolo per ogni passaggio."
S9. Provenance rule: no invented provider. Use route metadata and indexed sources. If upstream provider is not verified, mark `UNVERIFIED` and refuse a control-role assignment.
S10. Stack rule: Agent Reach CLI is currently installed and `doctor --layer agent-reach` with `AGENT_REACH_ENABLED=1` reports `up`; Bladebro is not on PATH and `doctor --layer browser` reports `missing`. Do not install either; record this in the report.

## Tasks

T1 | S1-S10 | scout workflow | done | mapped current generator, role map, source stack, tests and tool state
T2 | S1-S10 | parent inline | done | ODD ledger created before first write
T3 | S2-S4 | researcher workflow | done | Firecrawl + BrowserOS + X posts; Agent Reach up, Bladebro missing and provider evidence
T4 | S5-S9 | architect workflow | done | invariant: control upstream vendor differs from every writer vendor
T5 | S5-S9 | developer workflow | done | implement provider-aware selection and tests
T6 | S7 | reviewer workflow | done | two review rounds; four defects fixed; final reviewer PASS
T7 | S9,S10 | parent inline | done | 103/103 tests, generator PASS; committed ed7a969 and pushed to origin/main

## Log

L1. User request verbatim:

Tutto sbagliato comeokta la eicerca usatontuttomlo stack data search stack con anche agent reach e bladebro ao che funzioannoa nche lroor e sopristto vorrei avwre modelli ed alisi e ruolu il cui reviwer sia altro mdoello per vaere comaorazione logica con altro soggetto come fa vekexasia lo stesosmroovider per ruolo crea solo erori ci sece sempre un llm opposto  e correggi le modicihe oroposte usa worfjlow extensible con rispettivo ruolo

L2. 2026-11-22: baseline. `main` clean at `b86297e`. Explorer found the defect: `modelFamily()` in `scripts/recommend-periodic.mjs:43-50` compares model-name tokens, not upstream provider; `writerModel` at `:121` comes from benchmark mapping instead of configured writer alias; control roles at `:123-139` can still emit same-provider `independent ?? best`. Tests at `scripts/recommend-periodic.test.mjs:18-48` lock in the old family wording. Stack check: `command -v agent-reach` → `/root/.local/bin/agent-reach`; `AGENT_REACH_ENABLED=1 doctor --layer agent-reach --json` → `up`; `command -v bladebro` empty; `doctor --layer browser --json` → `bladebro missing`, BrowserOS and Playwright `up`.

L3. 2026-11-22: T5 implemented in `scripts/recommend-periodic.mjs` + `scripts/recommend-periodic.test.mjs`. `modelFamily()` is gone; `providerIdentity()` derives vendor and billing domain from indexed evidence (`openai-models`, `google-gemini-models`, `anthropic-models`, `opencode-go-models`) and fails closed, `writerProviders()` reads the configured writer aliases of `roles.modelAliases`, `controlCandidates()` keeps measured exact+review PASS rows whose catalog row lists the same effort with context >= 200000 and maxOutput >= 32768, and `selectControl()` keeps the current route and emits a `CONFLICT ... human decision required` string whenever the writer set is empty, unverified, or no candidate is independent. Report and JSON now carry a writer-provider pair set and a four-row independence table. `node --test scripts/recommend-periodic.test.mjs` → 4/4 PASS; `node --test scripts/*.test.mjs` → 101/101 PASS; `node scripts/recommend-periodic.mjs --weekly --date 2026-11-21 --out-dir <temp>` → `canonical files unchanged`; `git diff --check` → clean. Mutation check: allowing a writer-vendor clash makes the same-provider test fail, so the invariant is covered.

L4. Developer implementation and two reviewer rounds completed. Fixes: control roles are reviewer/oracle/verifier/security; writer provider is read from configured aliases and proposed aliases; verified vendor is required; gateway billing stays UNVERIFIED; same-vendor or same verified billing cannot select a reviewer; an unverified writer or proposed writer clash keeps current routes with CONFLICT. Added two X @opencode posts as WEAK promotional sources. Focused tests 6/6, full suite 103/103, generator exit 0, git diff --check PASS. Final independent reviewer: PASS on all four previously found defects; its own test run was NOT RUN because that role had no shell, parent ran the tests.

L5. Second GGA review found two remaining defects: final control validation ignored writers.blocked, and the proposed canon diff labelled all routes Pi-listed and inference-verified including kept current routes. Both fixed: final validation fails closed on any unverified writer in the final proposal, and the canon proposal distinguishes changed measured routes from kept current routes not re-probed. Full suite 103/103 PASS, generator exit 0, git diff --check PASS.

L6. Third GGA review found three remaining provenance defects and parent corrected them: providerIdentity now verifies vendor only from indexed route-level evidence (gateway GPT routes are vendor-attributed but not verified as serving upstream); selectControl returns proposed=null on CONFLICT instead of emitting an unverified current route; proposeCanon distinguishes changed measured routes from kept routes and aggregates mixed provenance. Final proposal is UNRESOLVED for all four control roles because no verified opposite-provider reviewer exists in indexed evidence. Full suite 103/103 PASS, generator exit 0, git diff --check PASS.

L7. Fourth GGA review fixed: null proposals are no longer written into alias/canon diffs; unresolved controls are excluded from proposed canon rows; DeepSeek Go provider is UNVERIFIED at exact gateway route level; stale terra-vs-luna independence row removed from report. Final generator: writerProviders pairs empty, three unverified alias routes, all four control roles proposed=null, no alias/canon change. Full suite 103/103 PASS, git diff --check PASS.

L8. 2026-11-22 reconciliation: T7 closed. `ed7a969 fix(model-fit): enforce cross-provider reviewer independence` is an ancestor of `origin/main` (`git branch -r --contains ed7a969` -> `origin/main`), so the commit and push it listed as pending are done. The dated artifacts generated before the fix, `reports/2026-11-22-periodic-recommendation.{md,json,diff}`, were also regenerated from the current generator with `node scripts/recommend-periodic.mjs --weekly --date 2026-11-22`: the `different family terra from writer family luna` independence text and the obsolete `gpt-6-sol` control-role proposal are gone, replaced by `CURRENT ROUTE KEPT` rows plus `CONFLICT UNVERIFIED writer provider ... human decision required`. Two runs into separate `--out-dir` trees produced byte-identical files. Canonical files and live role settings unchanged (sha256 verified before and after).
