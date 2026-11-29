# v0.4.7

Release data: 2026-11-29 (UTC). This patch release packages the completed Wayfinder verification work and the canonical threshold policy without changing role routes or credentials.

## Contents

- Added a bounded, read-only `health-probe.mjs` CLI that classifies canonical primaries as healthy, dead or unknown, reports per billing family and exits 2 on any UNKNOWN.
- Added `skill-parity.mjs` to compare the repository tracked tree with the deployed skill copy, name differing files and refresh one-way with a dated backup.
- Centralized context, output, reserve and trigger defaults in `references/threshold-policy.json`; report, benchmark, role-fit, quota and periodic recommendation consumers read that file. Below-threshold cells are `ADVISORY`, never `FAIL`.
- Recorded the Wayfinder map evidence, recovery-signal decision, quota-gate decisions, no-live-route policy and provider-inventory ADR/glossary.

## Verified

- `npm run package:check`: PASS.
- `npm test`: PASS (167 tests).
- `node scripts/threshold-policy.mjs`: PASS.
- Focused health-probe, skill-parity, threshold-policy and consumer tests: PASS.
- `npm pack --dry-run --json`: PASS.
- `git diff --check`: PASS.
- GGA v2.10.1: PASSED on the three development commits.

## Publication

- Published by the remote `v0.4.7` tag workflow with npm Trusted Publishing (OIDC).
- No local installation, local package install or credential file is part of this release.

# v0.4.6

Release data: 2026-11-29 (UTC). This cycle keeps the npm Trusted Publishing path unchanged and delivers the reusable package-verification action plus deterministic single-write alias proposals.

## Contents

- A root `action.yml` exposes a composite GitHub Action that runs the package metadata check and the full test suite with Node.js 24 and pinned npm 11.5.1; the publish workflow now calls it with `uses: ./`.
- Periodic model/effort recommendation builds the alias map once from final decisions, so withdrawn control-role proposals cannot remain in the generated `settings.json` diff.
- The audit ledger records the remaining environment-dependent verification gaps as follow-up work.

## Verified

- `npm run package:check`: PASS.
- `npm test`: PASS (150 tests).
- `node --test scripts/recommend-periodic.test.mjs`: PASS (8 tests).
- `npm pack --dry-run --json`: PASS.
- `git diff --check`: PASS.
- Reusable Action verification: focused tests PASS, workflow/static review PASS, GGA v2.10.1 `STATUS: PASSED`.

## Publication

- Published by the remote workflow after the `v0.4.6` tag passes its checks and any configured Environment approval.
- The GitHub Action is delivered from the repository tag or branch containing `action.yml`; it is separate from the npm artifact.

# v0.4.5

Release data: 2026-11-29 (UTC). This release keeps npm Trusted Publishing through GitHub Actions OIDC and removes the provenance flag that npm rejects for private GitHub source repositories.

## Contents

- npm publication remains on `v*` tags with Node.js `24.x` and the optional `npm-publish` Environment gate.
- The workflow publishes with OIDC Trusted Publishing and `npm publish --access public`, without `--provenance`.
- The deterministic report fixture and missing-`reports/` handling from `v0.4.4` remain included.

## Verified

- `node scripts/package-check.mjs`: PASS.
- `npm test`: PASS (145 tests).
- `npm pack --dry-run --json`: PASS.
- `git diff --check`: PASS.

## Publication and limits

- The previous `v0.4.4` workflow passed all tests but npm rejected its provenance bundle because the GitHub source repository is private; npm has no `0.4.4` version.
- This release is published only by the remote workflow after the `v0.4.5` tag passes its checks and any configured Environment approval.

# v0.4.1

Release data: 2026-11-25 (UTC). `v0.4.0` non e stato riscritto: il tag annotato resta `9bc4600` e punta al commit `eca1c28`.

## Contenuto

- Indici permanenti per parametri di confronto, provider e abbonamenti: `references/parameter-index.*`, `references/provider-index.*` e `references/comparison-table.md`.
- Report generator con guard sul percorso di output: `scripts/report.mjs` rifiuta scritture fuori dal worktree del repository o dalla copia installata.
- Contratto di memoria del repository in `.ai/`: Markdown autorevole, Engram come cache, confini di ownership e decisioni Wayfinder registrate.
- Doctor con probe di capability distinte dalla liveness per Crawl4AI, Playwright e Scrape01.
- SkillOpt con record di evidenza redactato e schema dedicato, senza echo di stdout grezzo.
- Matrice canonica aggiornata per i ruoli di controllo: reviewer, oracle, security e verifier usano `cliproxyapi/gemini-4-hydrogen-xhigh`.
- Route DeepSeek invariate: `opencode-go/deepseek-v4.1-flash:high` per scout, developer e tests-expert; `opencode-go/deepseek-v4-pro:high` per architect, debugger, release e sre.
- Work unit correlati completati nei repository collegati: backup locale e restore drill in `cliproxy-stack`; modulo `ai-memory` first-class in `setup-ai`; specchio configurazione e guardrail aggiornati in `dotenv`.

## Verificato

- `pi-model-fit`: `node --test scripts/*.test.mjs` PASS, 132/132, eseguito in sessione Piagent pulita con workflow `clean-session-full-suite`.
- `pi-model-fit`: `git diff --check` PASS; controlli contrattuali focalizzati 21/21 PASS.
- `dotenv`: `node --test tests/medium-effort-policy.test.mjs` PASS, 4/4.
- `cliproxy-stack`: `node --test scripts/local-ops.test.mjs` PASS, 14/14; restore drill reale PASS.
- `setup-ai`: `bash tests/container-matrix.sh` PASS, matrice container 7/7.
- Verifier indipendente precedente: PASS 8/8, run `f9a49d33-e335-4e07-b7aa-0140cd640833`.
- Refresh gateway: `docker compose pull` ha aggiornato CLIProxyAPI e PostgreSQL ma e uscito 18 tentando di pullare `cpa-usage-keeper:local`, immagine locale; `docker compose up -d` e il force-recreate del Keeper sono riusciti. Gateway HTTP 200 e Keeper HTTP 200.
- Refresh prezzi: `node scripts/cliproxyapi-sync.mjs` ha scritto `references/gateway-sync/2026-11-25/` con 38 modelli e 27 price match. `node scripts/prices.mjs --json` ha completato con fonti models.dev, LiteLLM e Pi.dev/opencode-go ok; Pi.dev/google-antigravity HTTP 404.
- Backup reale: ruolo PostgreSQL `backup` creato con grant aggiuntivi sulle sequenze; `./scripts/backup-local.sh` exit 0, dump `data/backups/keeper-20261125T080251Z.dump`, snapshot restic `01fa0ff4`, retention 30 daily.
- Restore drill reale: `./scripts/restore-drill.sh` exit 0, 2216 file verificati, dump e GitStore config restaurati dall'ultimo snapshot.
- Report di oggi: `reports/2026-11-25.md` generato con 28 modelli CLIProxyAPI mappati, 21 ruoli e matrice GGA.

## Non verificato

- Inferenza live su `cliproxyapi/gemini-4-hydrogen-xhigh`: due probe sequentiali con timeout, nessuna risposta assistant.
- Login OAuth reale con account attivo: cinque tentativi Antigravity; il browser non raggiunge `localhost:51121` e il callback incollato e arrivato dopo il timeout del CLI.
- Windows e macOS nativi per `setup-ai`: solo container matrix Linux eseguita.
- Entitlement, quota e latenza per le route catalogate restano sconosciuti.

## Pubblicazione e limiti

- `npm publish` NON RUN: il repository non ha `package.json` e il comando e fallito con `ENOENT`. La distribuzione resta Git tag piu Skills CLI, come da evidenza preesistente.
- Tag annotato `v0.4.0` e GitHub release `v0.4.0` non modificati.
- Nessun file `.env`, token, chiave o password e stato stampato o committato.

## Rischio residuo

La configurazione live e gia sulla nuova route Gemini 4, ma il probe di inferenza e andato in timeout: il codice puo essere pubblicato mentre l'entitlement e la salute della route restano non dimostrati.
