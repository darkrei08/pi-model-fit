# OI-14 integration release gate — v0.8.0 candidate (2026-12-14)

Gate assembled from OI-01..OI-13 (#249-#259), IMP-04 (#269) and the
#192 live-evidence blocker, on dev `260fcce` (plus this gate commit).
Evidence class per item: **synthetic** = hermetic tests/fixtures in
this repo; **live** = production host/provider evidence. Verdicts:
PASS, BLOCKED (named owner + unblock action), NOT RUN.

| Item | Ticket | Evidence class | Verdict | Evidence / blocker |
|---|---|---|---|---|
| Release reconciliation | OI-01 #249 | git/gh state | PASS | PR #248; dev tree == main fee010c at gate open; 0 open PRs at reconciliation |
| Quota env legs (Keeper/OpenCode) | OI-02/OI-03 #192 | live | BLOCKED | Owner: operator. Unblock: provision Keeper URL/token/auth-indexes + OPENCODE_API_KEY (single 600 weekly.env + systemd EnvironmentFile, exact steps on #192). Blocks live slices of OI-05/OI-11 only; synthetic slices PASS below |
| Reservation ledger hardening | OI-04 #250 | synthetic | PASS | PR #266 merged dev 2da0ffe; follow-ups #264/#265 BLOCKED on external Keeper/HerdR lease surface (owners: those repos; read-only trace done on #264) |
| Zero-extra-spend fallback | OI-05 #251 | synthetic PASS / live NOT RUN | PASS* | 226d7d6: exhausted pool closes, paid/free/opaque never selected under billing=subscription, selector/explain parity; 118/118. *Live slice blocked on #192 |
| Canonical billing-pool identity | OI-06 #252 | synthetic | PASS | PR #270 merged dev 75d9cfb (verified attributed pool required for Go quota) |
| Telemetry correlation | OI-07 #253 | synthetic | PASS | b56d11c: 60-row inventory, K1-K5 keys, sent-effort provenance (never inferred from reasoning tokens), upstream proposals U1-U6 draft-only; 38/38 |
| Generation budgets | OI-08 #254 | synthetic | PASS (finding) | 5fa8703: 8-layer model; all 7 roles NOT ENFORCEABLE for smaller budgets today (no verified role caller); W11 seam pin; 47/47 |
| Adaptive context budgeting | OI-09 #255 | synthetic | PASS (proposal) | 6082c0b: per-role targets mostly NOT VERIFIED from CP-R evidence; ADR-0013 located (.ai/decisions/0013), constraints restated, no silent apply; drift preview behavior unchanged, 43/43. Live settings application NOT RUN (ADR-0013) |
| Benchmark intelligence | OI-10 #256 | synthetic | PASS | e9bdace: 16-row evidence table A/B/U + contamination UNKNOWN where unstated, taxonomy 1 covered/5 partial/3 gap; 14/14. Live campaigns NOT RUN by design (zero spend) |
| Shadow adaptive routing | OI-11 #257 | synthetic | PASS | 072adc0: pure shadow function, gate-passing candidates only, applied:false + explicit apply gate, deep-freeze no-mutation test; 42/42. Live evidence pending #192 |
| CLI/TUI efficiency | OI-12 #258 | measured local | PASS | a688280: version 83ms, status cache-hit 96.5ms, fit select 16.2s (external pi probes dominate), tarball 803,585B; MF-14 threshold not met, stay-Node; 8/8 incl tarball-smoke |
| Periodic intelligence on host | OI-13 #259 | live (host) | BLOCKED (time) | Owner: systemd timer. Facts at gate time 2026-12-14 00:36+01:00: weekly-refresh.timer enabled+active, LAST empty, journal empty, first elapse 2026-12-14 06:17:13 CET. Unblock: elapse passes, then journal/output check on #259 |
| Staged resumable release | IMP-04 #269 | synthetic + local scratch | PASS | 8da3022 + integration f2af521; independent verifier PASS defects 1-5 pre-merge (c76c3206) and on merged 260fcce (9bde5b02); scratch stage→AWAITING verified locally. Live Actions run NOT RUN until this release's tag dispatch (this gate is that proof by execution). Minor gaps: NPM_STAGED never emitted; reconcile relabels never-staged missing as AWAITING (fail-safe, no release) |

## Gate commands (run on dev candidate, 2026-12-14)

- `npm run package:check` — PASS (see release PR).
- `node --test scripts/publish-workflow.test.mjs` — PASS (in release PR checks).
- `npm test` — merged-dev run at 260fcce: 742 tests, 741 pass, 1 skipped
  (pre-existing CONTRACT-BLOCKED, upstream cliproxyapi#62), 0 fail.
  Re-run on the release branch is recorded in the release PR.

## Blockers summary

- #192 (operator provisioning) — blocks live quota evidence slices only.
- #259 (time) — first timer elapse 2026-12-14 06:17 CET; verdict after elapse.
- #264/#265 (Keeper/HerdR owners) — no lease surface exists yet; proposals drafted.
- #263 (operator decision) — upstream pi-atelier contribution for Session Recap.

None of the blockers is a synthetic-path defect in this candidate.
Live-evidence items are explicitly NOT RUN, not silently PASS.

## Release decision

Operator-owned: the operator authorized the definitive release
(dev → main → tag `v0.8.0` → publish) on 2026-12-14. Publish itself
runs only through the tag-triggered publish.yml (trusted publishing);
no local publish.
