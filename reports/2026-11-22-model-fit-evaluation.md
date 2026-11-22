# PR resolution and model-fit evaluation - 2026-11-22

## 1. Attività chiuse

| id | path:line | stato | commit |
|---|---|---|---|
| PR38 | `scripts/report.mjs:88`, `scripts/report-helpers.mjs:1`, `scripts/benchmark.test.mjs` | closed | `b0fb79d` |
| PR37 | `scripts/cache-audit.mjs:1`, `scripts/cache-audit.test.mjs:1`, `tests/fixtures/prompt-cache-session.jsonl:1` | closed | `01de134` |
| PR36 | `references/rubric.md:5-13` | closed | `774c5d7` |
| PR35 | `odd/tasks/resolve-prs-and-model-refresh-20261122.md` L6 | closed as superseded | `a573dd3` |
| PR34 | `odd/tasks/resolve-prs-and-model-refresh-20261122.md` L7 | closed as superseded | `7e4a327` |
| PR30 | `docs/agents/issue-tracker.md:1`, `docs/agents/triage-labels.md:1`, `docs/agents/domain.md:1` | closed as superseded | `6b2c5a8` |
| PR31 | `odd/tasks/resolve-prs-and-model-refresh-20261122.md` L10 | closed as superseded | `1989fcd` |
| PR32 | `odd/tasks/resolve-prs-and-model-refresh-20261122.md` L11 | closed as superseded | `40ce2d9` |
| Local gaps | `scripts/doctor.mjs:14,17,18`, `scripts/stack-docs.test.mjs:1`, `references/research-toolchain.md:19-37` | closed in prior work units | `7655350`, `66231f7`, `370a10f`, `2719d31`, `b708d6b`, `f03bc46`, `ed2a752` |

## 2. Attività superate

| attività | prova |
|---|---|
| PR38 obsolete audit report | current main has newer `reports/2026-11-21*` and `reports/2026-11-22-open-work-and-gate.md`; the stale 2026-10-24 report was not copied |
| PR37 runtime refresh extension | conflicts with proposal-only policy in `SKILL.md:96`, `README.md:25` and `prompts/model-fit-refresh.md:42`; only cache audit extracted |
| PR35 market assignment report | dated 2026-10-31; newer 2026-11 reports and canonical matrix supersede it |
| PR34 operational rubric | current `references/rubric.md`, playbook and `references/benchmarks/2026-11-21/matching-types.md` supersede its thresholds |
| PR30 skill restructure and HA scripts | current SKILL/scripts are newer; only missing `docs/agents/*` files were extracted |
| PR31 non-proxy failover report | current HA matrix rewritten with bare ids; old report no longer matches |
| PR32 free-route verdict | 2026-11 benchmark supersedes the October manual-only/never verdict |

## 3. PR finali

| PR | Stato finale | Azione |
|---|---|---|
| 38 | chiuso | fix applicata su main come `b0fb79d`, commento e chiusura |
| 37 | chiuso | cache audit estratto come `01de134`, resto superato, commento e chiusura |
| 36 | chiuso | colonna Source applicata come `774c5d7`, commento e chiusura |
| 35 | chiuso | superato da report 2026-11, commento e chiusura |
| 34 | chiuso | superato da rubrica/playbook/benchmark correnti, commento e chiusura |
| 30 | chiuso | tre file `docs/agents/*` estratti come `6b2c5a8`, resto superato, commento e chiusura |
| 31 | chiuso | superato da matrice HA corrente, commento e chiusura |
| 32 | chiuso | superato da benchmark 2026-11, commento e chiusura |

`gh pr list --repo darkrei08/pi-model-fit --state open` restituisce output vuoto.

## 4. Gate data search stack

| Check | Esito |
|---|---|
| `command -v bladebro` | FAIL, output vuoto |
| `command -v agent-reach` | PASS, `/root/.local/bin/agent-reach` |
| `doctor --layer agent-reach` con `AGENT_REACH_ENABLED=1` | PASS, `state: up` |
| `doctor --layer browser` | BrowserOS `up`, Playwright `up`, Chromium `up`, Bladebro `missing` |
| branch agent-reach | `feat/agent-reach-bridge...origin/main [ahead 5]`, `ls-remote origin` vuoto |
| branch bladebro | checkout `data-research-stack` con modifiche non committate su `feat/lz4-scrapling`, `ls-remote origin feat/agent-search-bladebro-integration` vuoto |

**Gate: FAIL.** Non ho installato né forzato Bladebro o Agent Reach. Ho usato la suite normale funzionante di data search stack: `scripts/doctor.mjs`, `scripts/preflight.mjs`, `scripts/inventory.mjs`, `scripts/quota.mjs`, `scripts/matrix.mjs`, `scripts/benchmark.mjs`, `scripts/recommend-periodic.mjs` e una sola ricerca Firecrawl pubblica su fonti ufficiali/OpenAI. Agent Reach è `up` come layer ma il suo branch non è pushato; Bladebro non è utilizzabile.

## 5. Budget

| Voce | Scelto | Consumato |
|---|---:|---:|
| Probe inferenza per route | max 1 | 0 |
| Pass web per fonte ufficiale | max 1 | 1 ricerca Firecrawl |
| Tetto spesa | $0.05 | $0 |
| Retry su 429 | 0 | 0 |

Nessuna nuova probe CLIProxyAPI è stata eseguita: gate FAIL e budget di inferenza non consumato.

## 6. Valutazione modelli

| Modello | Route | Asse | Valore misurato | Fonte |
|---|---|---|---|---|
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | route ctx/out | 272K / 128K | `pi --list-models`, `/tmp/eval-inventory.out` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | effort | high attivo nei ruoli reviewer/oracle/security | `/tmp/eval-inventory.out` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | Terminal-Bench 4 | 44% | `references/comparison-canon.md:49,114` e `/tmp/eval-matrix.out` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | TTFT | 8.98 s high, 100.86 s max | `references/comparison-canon.md:49` |
| `gpt-6-sol` | `cliproxyapi/gpt-6-sol` | entitlement/quota | UNVERIFIED; piano Codex opaque | `/tmp/eval-quota.out` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | route ctx/out | 500K / 128K | `references/benchmarks/2026-11-21/summary.json` e Firecrawl `models.opencode.ai/models/openai/gpt-6.2-sol/` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | price | $2/$10 per 1M | Firecrawl `opencode.ai/data/openai/gpt-6-sol.md` e `references/source-index.md` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | local task suite | 4/4 a medium 2.75 s, xhigh 2.79 s | `references/benchmarks/2026-11-21/summary.json` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | llmbenchmark | overall 79.9, coding 83.1, board 2026-11-21 | `references/source-index.md` |
| `gpt-6.2-sol` | `cliproxyapi/gpt-6.2-sol` | 429 | precedente `model_cooldown`, non riprovato | `odd/tasks/reviewer-provider-separation-20261121.md:28` |
| `gpt-6.1-terra` | `cliproxyapi/gpt-6.1-terra` | local task suite | 4/4 a high 2.41 s | `references/benchmarks/2026-11-21/summary.json` |
| `gpt-6.1-terra` | `cliproxyapi/gpt-6.1-terra` | independence | NON VALIDA come indipendente da `luna`: entrambe OpenAI/openai-codex; vecchia proposta family-based rimossa | scripts/recommend-periodic.mjs + references/source-index.md |

La matrice canonica non è stata modificata: non ci sono nuove misure di inferenza, quota o TTFT sufficienti per sostituire i valori correnti.

## 7. Comandi e test

| Comando | Esito |
|---|---|
| `node --test scripts/*.test.mjs` | PASS 98/98 |
| `node scripts/doctor.mjs --json` con `AGENT_REACH_ENABLED=1` | exit 0, Bladebro `missing` |
| `node scripts/preflight.mjs --json --refresh` | exit 0 |
| `node scripts/inventory.mjs --table` | exit 0, 21 ruoli |
| `node scripts/quota.mjs --table` | exit 0, developer/tests-expert floor FAIL |
| `node scripts/matrix.mjs --table --aliases` | exit 0 |
| `node scripts/benchmark.mjs --json` | exit 0, correctness FAIL, inference NOT RUN |
| `node scripts/recommend-periodic.mjs --weekly --date 2026-11-22` | exit 0, proposte scritte in `reports/2026-11-22-periodic-recommendation.*` |
| `gh pr view` / `gh pr diff` per 38,37,36,35,34,30,31,32 | eseguiti |
| `gh pr list --state open` | nessun PR aperto |
| `git diff --check` | PASS |
| `git status --short --branch` | riportato a fine turno |

## 8. Commit e push

Commit pushati su `origin/main` in questa sessione:

- `b0fb79d` fix(model-fit): fail closed on unavailable recommendations
- `01de134` feat(model-fit): add session prompt cache audit
- `774c5d7` docs(model-fit): cite sources in role rubric
- `a573dd3` docs(model-fit): close superseded PR 35 ledger
- `7e4a327` docs(model-fit): close superseded PR 34 ledger
- `6b2c5a8` docs(model-fit): restore AGENTS referenced docs
- `1989fcd` docs(model-fit): close superseded PR 31 ledger
- `40ce2d9` docs(model-fit): close superseded PR 32 ledger

PR: 8 chiusi, 0 aperti, 0 nuovi PR creati.

## 9. Non verificato

- Nuove probe inferenza CLIProxyAPI: **NOT RUN**, gate FAIL.
- Quota live e comportamento 429 di `gpt-6.2-sol`: **UNVERIFIED**.
- Bladebro runtime: **BLOCKED**, binario assente e branch non pushato.
- Agent Reach session on origin: **BLOCKED**, branch locale ahead 5, remote ref assente.
- Reddit bodies: **BLOCKED**, JS challenge.
- Post X ufficiali: **UNCONFIRMED**, nessun post aperto.
- Pager `/pi-model-fit` con tasti reali: **BLOCKED**, serve TUI interattiva.
- Gemini 4 family: **BLOCKED**, gateway non registra i modelli.
- Il report storico di ciascun PR chiuso non è stato importato quando superato da evidenza 2026-11.

## Cross-provider reviewer correction (same day)

- Root cause fixed: `scripts/recommend-periodic.mjs` no longer treats `luna`, `sol`, `terra` and `astra` as independent families; all are OpenAI on `openai-codex`.
- Control roles are `reviewer`, `oracle`, `verifier`, `security`. Writer provider is derived from configured aliases and from final proposed aliases. No same-vendor reviewer, no fallback to `best`, and no reviewer if a writer provider is UNVERIFIED.
- Gateway billing is reported UNVERIFIED unless the indexed route is an `opencode-go` catalog entry. Vendor and billing domain are separate evidence fields.
- X evidence: two opened @opencode posts are recorded in `references/source-index.md` as WEAK promotional signals (GLM-5.3/DeepSeek 60% off; Hy4 flash free). They do not affect model choice.
- Stack used: HTTP/Firecrawl/BrowserOS and Agent Reach CLI probe; Bladebro was checked and found missing, not installed.
- Verification: focused tests 6/6, full suite 103/103, generator exit 0, `git diff --check` PASS, final independent reviewer PASS on all four earlier defects.

- Second GGA corrections: final control validation fails closed on any UNVERIFIED writer in the final proposal; proposed canon rows distinguish changed measured routes from kept current routes not re-probed. Full suite 103/103 PASS.

- Third GGA corrections: failed-closed provider provenance, null proposals on CONFLICT, and honest canon provenance. Final generator result: no verified opposite-provider reviewer exists in indexed evidence, so all control roles remain UNRESOLVED and no alias/canon change is proposed. Full suite 103/103 PASS.

- Fourth GGA corrections: null routes never enter diffs, unresolved controls never enter canonical matrix, route-level provider provenance fails closed. Final status: no verified opposite-provider reviewer is currently provable; all control-role recommendations are UNRESOLVED and no configuration change is proposed. Full suite 103/103 PASS.
