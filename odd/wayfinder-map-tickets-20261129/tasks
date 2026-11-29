# Feature: develop Wayfinder map ticket indications
Branch: feat/orchestrated-task-completion-20261125
Route: map #19 and map #20 child tickets, in issue order
Commit: pending

## Specs

S1. "SViluppiamo le indicazione dei tiket della mappa"
S2. "Segui il primo ticket aperto e non bloccato nell'ordine."
S3. "Esegui solo le azioni esplicitamente descritte in quel ticket."
S4. "Se il ticket è `Research` o `Grilling`, esegui le attività di analisi previste."
S5. "Non inventare nuove funzionalità oltre al ticket selezionato."
S6. "Aggiungi o aggiorna test per il comportamento modificato."
S7. "Controlla `git status --short --branch` e `git diff --check`; preserva le modifiche esistenti."

## Tasks

- T1 (S1-S5): Resolve #22 recovery signals. Done: source-backed resolution, ticket closed, map #19 updated.
- T2 (S1-S5): Resolve #23 quota gate shape. Done: HITL decisions recorded, ticket closed, map #19 updated.
- T3 (S1-S7): Resolve #24 health-probe CLI. Done: script, tests, real run, ticket closed, map #19 updated.
- T4 (S1-S5): Resolve #25 no-live-route policy. Done: HITL decisions recorded, ticket closed, map #19 updated.
- T5 (S1-S5): Resolve #27 GGA adoption. Done: global profile updated, two real reviews, ticket closed, map #20 updated.
- T6 (S1-S5): Resolve #28 threshold defaults. Done: HITL decisions and research recorded, ticket closed, map #20 updated.
- T7 (S1-S7): Resolve #29 skill parity. Done: parity script, tests, real divergence/refresh/identical run, ticket closed, map #20 updated.
- T8 (S1-S7): Audit map state, tests, git state and report. Commit: pending.

## Log

L1. User request verbatim: "SViluppiamo le indicazione dei tiket della mappa".
L2. Authoritative state at start: map #40 had no open children; maps #19 and #20 had open children #22-#25 and #27-#29. #33 and #39 are standalone `wayfinder:task` issues with no parent map and were outside the selected map frontiers.
L3. #22 resolution: exact-route, same-account, fresh-nonce validated probe is the only recovery proof; headers, dashboards and error-text disappearance are reopen candidates only.
L4. #23 resolution: existing CLIProxyAPI Pi extension owns a per-family gate; matrix rewrites cover config mirrors only, require validated probes, dated backups and a redacted JSONL reason, with fail-closed writes.
L5. #24 implementation: `scripts/health-probe.mjs` and `scripts/health-probe.test.mjs`; 8/8 focused PASS, 161/161 full suite PASS, current matrix 5/5 healthy exit 0, unreachable fixture exit 2, settings hashes unchanged.
L6. #25 resolution: health probe fails, HA preflight and Pi session emit structured warnings; free automatic fallback allowed for all roles, with same-family control independence risk explicitly accepted by the user.
L7. #27 implementation: global GGA config backed up, `.mjs`/`.md` patterns added, timeout 900s; provider remains `kilo:reviewer-model`; real GGA reviews PASSED in pi-model-fit and pi-extensible-workflows with both files named; fixtures removed.
L8. #28 resolution: `references/threshold-policy.json` chosen as single canonical home; 200K context floor, 32K output floor, 64K preference, 276K/300K local PIVcc policy, advisory-only reporting.
L9. #29 implementation: `scripts/skill-parity.mjs` and `scripts/skill-parity.test.mjs`; real check found 5 differences, refresh copied 3 files and backed up 5, final check identical across 212 tracked files.
L10. Final audit: all child tickets of maps #19, #20 and #40 closed; no open PRs; package check PASS, full suite 161/161 PASS, git diff --check PASS; standalone #33 and #39 remain outside the selected map frontiers and are reported as not verified here.
