# Feature: resolve open PRs and run verified model refresh
Branch: main (push and PR updates authorized)
Delivery strategy: one work unit per PR or local gap; proposal only for canonical matrix unless verified
Test runner: `node --test scripts/*.test.mjs`, `git diff --check`, `node scripts/doctor.mjs`

## Specs

S1. User scope verbatim: "Chiudi gli ultimi ritocchini del repository e poi esegui `pi model fit` con una nuova valutazione dei modelli. Usa la suite data search stack con Agent Reach e Bladebro."
S2. In-scope verbatim: "I task e i gap locali residui del repository.", "Gli 8 PR aperti su `darkrei08/pi-model-fit`: 38, 37, 36, 35, 34, 32, 31, 30.", "Il controllo dello stato di Bladebro e Agent Reach.", "La nuova valutazione dei modelli con `pi model fit`."
S3. Out-of-scope verbatim: "installare Bladebro o Agent Reach, e modificare la matrice canonica senza una fonte verificata."
S4. Order verbatim: "Lavori un passo alla volta e verifichi ogni passo prima di iniziare il successivo.", "Un passo alla volta: chiudi e verifica un task o un PR prima di aprirne un altro."
S5. PR inspection verbatim: "Leggi lo stato degli 8 PR con `gh pr view` e `gh pr diff`. Per ogni PR scrivi cosa manca perché sia chiudibile."
S6. PR status verbatim: "Ogni PR deve avere uno stato esplicito alla fine: chiuso, aggiornato o ancora aperto con il motivo."
S7. Gate verbatim: "Controlla lo stato di Bladebro e Agent Reach solo con `command -v bladebro`, `scripts/doctor.mjs` con i layer `browser` e `agent-reach`, e lo stato dei branch nei rispettivi checkout. Non installare nulla."
S8. Research verbatim: "Esegui `pi model fit` per la nuova valutazione dei modelli con la suite data search stack. Se Bladebro o Agent Reach non risultano utilizzabili, non fermarti: usa la normale suite funzionante di data search stack e dichiara quale suite hai usato."
S9. Evidence verbatim: "Ogni affermazione sulla valutazione dei modelli deve avere una fonte nel repository o un comando eseguito.", "Rispetta i budget di probe già definiti nei documenti del repository. Registra il consumo effettivo."
S10. Final checks verbatim: "Esegui i test con `node --test scripts/*.test.mjs`. Esegui `git diff --check` e `git status --short --branch`. Controlla che ogni voce del report corrisponda a un commit o a un comando eseguito. Elenca esplicitamente tutto ciò che non hai verificato."

## Tasks

T1 | S1-S4 | parent inline | done | read AGENTS, docs, last report, ledger and todo; main clean at ed2a752
T2 | S2,S4,S5 | parent inline/workflow | done | PR #38 fail-closed fix applied on main; tests 94/94
T3 | S2,S4,S5 | parent inline/workflow | done | PR #37: session cache audit extracted; 4/4 tests
T4 | S2,S4,S5 | parent inline/workflow | done | PR #36: rubric Source column applied; suite 98/98
T5 | S2,S4,S5 | parent inline | done | PR #35 closed as superseded by 2026-11 reports
T6 | S2,S4,S5 | parent inline | done | PR #34 closed as superseded by current rubric/playbook
T7 | S2,S4,S5 | parent inline | done | PR #32 closed as superseded by 2026-11 benchmark
T8 | S2,S4,S5 | parent inline | done | PR #31 closed as superseded by current HA matrix
T9 | S2,S4,S5 | parent inline/workflow | done | PR #30: three docs/agents files extracted verbatim; suite 98/98
T10 | S7 | parent inline | done | gate FAIL; Agent Reach up, Bladebro missing/unpushed
T11 | S8,S9 | parent inline | done | local suite + one Firecrawl pass; canonical matrix unchanged
T12 | S9,S10 | parent inline | done | report written, tests 98/98; commit and push completed in `b86297e`

## Log

L1. User request verbatim:

## Ruolo
Sei un engineer senior che lavora nel repository `pi-model-fit` con accesso a file, shell e tool. Lavori un passo alla volta e verifichi ogni passo prima di iniziare il successivo.

## Obiettivo
Chiudi gli ultimi ritocchini del repository e poi esegui `pi model fit` con una nuova valutazione dei modelli. Usa la suite data search stack con Agent Reach e Bladebro.

## Ambito
Dentro l'ambito:
- I task e i gap locali residui del repository.
- Gli 8 PR aperti su `darkrei08/pi-model-fit`: 38, 37, 36, 35, 34, 32, 31, 30.
- Il controllo dello stato di Bladebro e Agent Reach.
- La nuova valutazione dei modelli con `pi model fit`.

Fuori dall'ambito: installare Bladebro o Agent Reach, e modificare la matrice canonica senza una fonte verificata.

L2. 2026-11-22: baseline verified. `git status` clean; HEAD and origin/main `ed2a752`. Ledger `close-open-work-data-search-gate-20261122` has all tasks done; previous report records gate FAIL and eight open PRs. PR #38 inspected: branch `audit/model-fit-skillopt`, open, no status checks, diff adds a fail-closed recommendation fix and a dated audit report; current main still has `?? candidates[0]` fallback in `scripts/report.mjs`, so the fix is not superseded.

L3. PR #38 resolved on main with the minimal equivalent fix: report recommendations now fail closed to exact Pi-listed routes; no fallback to unavailable candidates; focused regression test added. The PR's stale dated audit report and obsolete refactors were not copied. Full suite 94/94 PASS; `git diff --check` PASS. PR will be marked closed after push.

L4. PR #37 resolved on main by extracting only the session prompt cache audit capability from `39cd3c8fcc`: new `scripts/cache-audit.mjs`, `scripts/cache-audit.test.mjs` and `tests/fixtures/prompt-cache-session.jsonl`, one README command line, this ledger row. The runtime-model-refresh extension, its reference doc, the `preflight.mjs` hunk, `SKILL.md`, the October historical reports and the canonical matrix/data changes were not copied; they stay in the PR branch. `node --test scripts/cache-audit.test.mjs` 4/4 PASS, `node scripts/cache-audit.mjs --session tests/fixtures/prompt-cache-session.jsonl --json` emits `telemetry=OBSERVED` with 2 requests and 3 invalidations, full suite PASS, `git diff --check` PASS.

L5. PR #36 resolved on main by applying only its `references/rubric.md` change: the Source column plus the seven source cells, dates preserved verbatim from the PR; no canonical data or other rows touched. `references/context-budget.md` and `reports/2026-10-21.md` verified present, `git diff --check` PASS, `node --test scripts/*.test.mjs` PASS with 98/98.

L6. PR #35 inspected with gh pr view/diff: a single new report `reports/2026-10-31-market-assignment.md` describing October cooldowns and assignments. Current repo already has newer `reports/2026-11-21*.md` and the canonical matrix was refreshed afterwards. PR closed as superseded; no stale assignment imported.

L7. PR #34 inspected: a dated 2026-10-31 operational evaluation rubric. Current repo already has `references/rubric.md`, `docs/adr/periodic-model-fit-playbook.md`, `references/benchmarks/2026-11-21/matching-types.md` and newer benchmark evidence. PR closed as superseded; no historical thresholds imported.

L8. PR #30 partially resolved on main by extracting only the three AGENTS.md-referenced files from its diff: `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md` and `docs/agents/domain.md`, applied byte-identical via `git apply`. Its `SKILL.md` change, `scripts/catalog.mjs`, `drift.mjs`, `ha-drift.mjs`, `inventory.mjs`, `opencode-go-fit.mjs`, `report.mjs`, `role-groups.mjs`, their tests, the five `references/` edits and `odd/tasks/model-routing-wayfinder.md` were not copied. `node --test scripts/*.test.mjs` 98/98 PASS, `git diff --check` PASS, all three AGENTS.md references now resolve.

L9. PR #30 then closed as superseded: the remaining diff is a 54-commit-old October restructuring whose SKILL compression, budgetClass/opencode-zen reporting and fail-loud role loader are replaced by current scripts and policy; its example/live HA-order gate would fail 7/7 groups and requires a separate dotenv policy decision. Only the three missing docs/agents files were preserved.

L10. PR #31 inspected with gh pr view/diff: a dated report about adding opencode-go/gpt-6-luna as non-proxy failover. Current live and canonical HA groups were rewritten afterwards and already use bare provider/model ids; the historical matrix does not match current state. Closed as superseded; no report imported.

L11. PR #32 inspected: dated report declaring beam-free manual-only and iceman-never. Current 2026-11 model x effort benchmark and canonical matrix supersede those verdicts; PR was stacked on closed PR 30. Closed as superseded; no historical report imported.

L12. Final session: all eight PRs closed (four applied/extracted, four superseded), gate checked twice with only authorized commands and still FAIL, model evaluation executed with normal functioning suite plus one Firecrawl search, no new inference probes consumed, canonical files unchanged. Report at `reports/2026-11-22-model-fit-evaluation.md`.
