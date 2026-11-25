# Feature: wayfinder implementation 2026-11-24

Branch: work units on per-repo branches from current checked-out bases

Delivery strategy: parallel PiHerdr workflows by disjoint edit surface, then parent integration and verification

Risk: item 3 (canonical route contracts and shared memory contracts consumed by workflows)

## Specs

S1. Goal verbatim: "Usa Pier Orchestration. Lavora nella directory \"pi-model-fit\". Implementa e correggi secondo quanto individuato dalla mappa del wifinder. Risolvi tutti gli elementi entro stanotte."
S2. Scope decision verbatim: "Implementa anche route".
S3. Ownership decision verbatim: "Confini per dominio": stack owns runtime, store owns config/auth secrets, keeper owns usage data, pi-model-fit owns evidence and decisions.
S4. Backup decision verbatim: "Locale + drill": local restic repository in data/backups, protected local password, 30-day retention and verified restore drill.
S5. Memory decision verbatim: "Scelgiamo al soluzion e piu robusta evokuta e rispetto ai franework che uso di frequente e cos afa ia memory kit ? Diverna una skill o osso tuttonineittare in pi herdr osctrazion ondiver a amttra estensione pi ?"
S6. Memory arbitration: keep `ai-memory-kit` as CLI plus skill, install it as a first-class `setup-ai` module, expose its contract through `pi-herdr-orchestrator`, do not create a new Pi extension.
S7. Route authorization: control roles may move from `cliproxyapi/gemini-3.8-flash-high` to `cliproxyapi/gemini-4-hydrogen-xhigh` because the user explicitly selected route implementation.
S8. Wayfinder out-of-scope still applies to npm publish, live quota experiments, and replacing the existing quota/review maps.

## Tasks

T1 | S1,S3,S5,S6 | parent | close HITL tickets and update map | commit: none
T2 | S1 | workflow pi-model-fit core | guard installed reports and defer release alignment | done | commit: a442d6a (release alignment deferred as map out-of-scope)
T3 | S1,S3 | workflow pi-model-fit memory | add .ai/ contract and reconcile indexes/docs | done | commit: 46a587a
T4 | S1 | workflow pi-model-fit doctor/skills | doctor health probes, SkillOpt evidence schema, skill contract tests | done | commit: 9de5bc5
T5 | S2,S7 | parent | apply canonical control-route substitution with backups | done | commit: dotenv 141b06e; canon docs this branch
T6 | S3,S4 | workflow gateway stack | memory drift, backup timer/drill, keeper queue, OAuth normalizer | done | commit: 073123b
T7 | S5,S6 | workflow setup-ai memory | first-class ai-memory module and CLI hardening | done | commit: b5fd996
T8 | S1,S2,S3,S4,S5,S6 | parent verifier | quality gates and report | done | verifier PASS 8/8, run f9a49d33-e335-4e07-b7aa-0140cd640833
T9 | S1 | parent | local merge and release note | done | commit: this release-cycle commit

## Log

L1. User request verbatim: "Usa Pier Orchestration. Inizia a implementare e a correggere secondo quanto individuato dalla mappa del wifinder. Individua quindi l'ordine di esecuzione e prosegui. Dobbiamo risolverli tutti entro stanotte."
L2. User selected: "Implementa anche route"; "Confini per dominio"; "Locale + drill"; and the custom answer quoted in S5.
L3. Execution order: HITL decisions and map update, pi-model-fit core, memory/docs, doctor/skills, canonical route, gateway stack, setup-ai memory, final verification.
L4. Route substitution is explicitly authorized only for the Gemini control-role move named in the map. DeepSeek routes stay unchanged.
L5. T2 report output guard: `scripts/report.mjs` now resolves its default target from the skill root and refuses, with exit status 1 and no write, any default or `--out` target outside the git worktree of a local checkout or an installed skill directory. Tests in `scripts/report.test.mjs` cover the refusal and the default in-repository path. Commit a442d6a on `fix/report-output-guard`, not pushed. v0.4.0 release evidence alignment is untouched by this work unit.
L6. T3 created the pi-model-fit `.ai/` contract with domain ownership, backup and route directives; commit 46a587a on `docs/repo-memory-contract`, merged into the working branch.
L7. T4 hardened doctor capability probes, SkillOpt evidence parsing and SKILL.md contract tests; commit 9de5bc5 on `feat/research-contract-hardening`, merged into the working branch. Live capability proof: Playwright and Scrape01 usable, Crawl4AI token absent so capability UNKNOWN.
L8. T5 applied the authorized control-route substitution: reviewer/oracle/security/verifier now use `cliproxyapi/gemini-4-hydrogen-xhigh`; live settings, enabledModels, reviewer HA primary and dotenv mirrors updated with backups. Dotenv commit 141b06e passed GGA and 4/4 focused tests. DeepSeek unchanged.
L9. T6 delivered local restic backup wrapper, restore drill and isolated OAuth login in cliproxy-stack commit 073123b; real restore drill PASS, 14/14 focused tests. T7 delivered setup-ai ai-memory module in commit b5fd996; full container matrix 7/7 PASS.
L10. Work-unit branches merged into `docs/v040-model-indexes`. Remaining work is final quality gates, independent verification and delivery report.
L11. Release cycle: merged `docs/v040-model-indexes` into local `main` with `git merge --ff-only`; added `RELEASE_NOTES.md` for a local `v0.4.1` draft and recorded the Non verificato state. No push, tag, GitHub release, live probe, backup-local write or OAuth login was performed.
L12. Stato Non verificato confermato nella release note: inferenza live Gemini 4, esecuzione reale di backup-local.sh, login OAuth reale e Windows/macOS nativi per setup-ai restano NON VERIFICATI. Nessun blocco operativo per merge e release note; v0.4.1 resta differito fuori dallo scope approvato della mappa. Nessun push, tag, GitHub release, probe live, backup reale o login OAuth eseguito.
L13. User authorized full v0.4.1 release and live refresh. Verified: compose pull/up and Keeper recreate, price sync (38 models, 27 matches), price drift probe, real backup role creation plus dump keeper-20261125T080251Z.dump, restic snapshot 01fa0ff4 and restore drill PASS, clean-session full suite 132/132, today report reports/2026-11-25.md. Non verified: Gemini 4 inference timed out twice; real OAuth login failed because BrowserOS cannot reach localhost:51121 and the pasted callback arrived after CLI timeout; native Windows/macOS not run. npm publish failed with ENOENT because there is no package.json. v0.4.0 was not rewritten.
