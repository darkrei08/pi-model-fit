# Release readiness assessment — Dynamic Matrix and Continuous MI (2026-12-14)

Scope: integration-readiness for a potential v0.9.0 minor release after
PRs #307–#311 and #314–#316 (matrix views, weekly pipeline stages, E2E
fixtures, lifecycle gate, status/Pages presentation, RC-01..RC-06 fixes).
Method: live handlers on this host, full local suite, CI runs, and
independent `gentle-ai-verify` re-runs recorded per check. No production
routing, effort pin, context policy, credential, subscription, or release
action was taken in producing this assessment.

## Repository readiness — READY as v0.9.0 release candidate (operator approval required)

| Check | Evidence | Result |
| --- | --- | --- |
| Canonical views A/B/C | `matrix.mjs --views --json` live: actual=21, proposal=21 (8 informational with `proposedRoute`, quota unknown), eligible=0 with blocking reasons (no quota legs in this env — honest unknown, not fabricated); default `--json` keys unchanged | PASS |
| Evidence propagation fixture → matrix → selector → report | `market-intelligence-e2e.test.mjs` 16 handler-level scenarios incl. lifecycle gate, pin preservation, cross-account isolation, no-write byte-identical settings fixture | PASS |
| RC-01 dead seam | Reproduced: CLI ctx lacked provenance/quota (eligible structurally 0). Fixed via `buildViewsContext` reusing inventory snapshot + `getQuotaEvidenceSnapshot({refresh:false})`; fixture with verified evidence yields eligible through the same context builder | PASS (fixture); live eligible still 0 until #192 legs exist |
| RC-02 proposal ≠ eligible | Proposal shows hard-gate-passing candidates with `operationallyEligible:false` when quota unknown; eligible contains only operationally authorized candidates; actual unchanged in tests | PASS |
| Capacity estimation | Estimator reproduces MI-05 exactly (80991 req/$100 from in-repo aggregates); categories OFFICIAL/EMPIRICAL/SCENARIO/NOT_ESTIMABLE; never feeds quotaVerdict | PASS |
| Weekly delta | `weekly-delta.mjs` 9 classes; failed refresh → zero removals; partial sections never read as removals; shadowOnly | PASS |
| Research freshness stages | Dry-run (writer worktree): outcome ok, freshness 115 fresh/2 unavailable, delta `researchNeeded` visible; probes never refresh semantic checkedAt (source-index diff 0); shadow recommendations genuine (21 recs, 0 eligible on live evidence), axes labeled proxies (ttft≠tps, tb4≠measured reliability), quota pool/window/unit compatibility required | PASS (dry-run); live probe path with stale targets NOT RUN (0 stale in dry-run) |
| Lifecycle gate | Retired excluded in select+explain (incl. pin-rejected), announced selectable with note, date-aware via injected `now`; Argon announced eff. 2026-12-15, MiMo retired 2026-10-21 wording, beam-free retired/provider-scoped, GLM-5.2 provider-scoped announced | PASS (executed negative control in prior verifier run) |
| CLI compatibility | Additive only: `views` opt-in key, `status --view matrix` passthrough, Pages delta section omitted when artifact absent; width contract intact | PASS |
| Pages generation | Build smoke exit 0 on real repo (no delta artifact) and fixture (Weekly changes renders) | PASS (smoke); production deploy NOT VERIFIED (workflow triggers on main) |
| Runtime compatibility | Mandatory harness local 40 pass/1 skip; CI pinned cliproxyapi 1.5.1 PASS on every wave PR; CONTRACT-BLOCKED #62 skip preserved | PASS |
| Operator pin preservation | E2E 13 + lifecycle pin tests: pins preserved, pin-on-retired rejected by design (safety beats pin) | PASS |
| Financial safety | Estimates never authorize quota (E2E 15); quota-move still env-gated; no new apply path; no paid inference anywhere in wave | PASS |
| No unauthorized writes | Wave diffs limited to declared files per PR; E2E no-write fixture byte-identical | PASS |
| Suite / packaging | Full local suite at `f022616`: 823 tests, 822 pass, 0 fail, 1 skip; `package:check` PASS; `git diff --check` PASS | PASS |
| CI | Runs for PRs #307–#311, #313–#316: test+runtime PASS each (latest #314 rerun 49282258877) | PASS |

## Intelligence integration readiness — READY with declared degradations

- Freshness/delta/shadow stages run in the weekly chain and degrade
  visibly (artifact `references/weekly-delta/<date>.json`); semantic
  verification of retrieved content remains `pending-agent-or-operator`
  by design — HTTP 200 never refreshes a semantic `checkedAt`.
- Shadow-routing is genuinely wired through an adapter over selector
  results (proxy axes labeled; quota compatibility enforced), unlike the
  prior rows-count placeholder.
- Remaining integration debt, none blocking repository readiness:
  shadow-routing lib internal axes still consume adapter-fed ttft/TB4
  proxies (labels carry the caveat); task family/complexity is exposed
  as additive fields + `--intent` override, full two-axis API deferred
  and documented in code.

## Live operational readiness — NOT READY (separate from repository)

| Item | State |
| --- | --- |
| #259 real scheduled elapse | Next 2026-12-21 06:17:34 CET; dry-run PASS only. Service still shows the 2026-12-14 failed outcome until a real run succeeds. |
| #192 live quota legs | Absent: `weekly.env` has comments only, shell env unset; unit intentionally has no EnvironmentFile. Live eligible remains 0 until provisioned. |
| #263 upstream Session Recap | Patch prepared and tested locally (comment on #263); upstream still 0.22.0 unfixed; submission needs operator authorization. |
| #264/#265 Keeper/HerdR reservations | Untouched external work; no lease integration exists or is claimed. |

## Recommendation

**Repository: v0.9.0 release candidate READY, subject to explicit
operator approval to tag/publish.** The feature set since 0.8.0 (dynamic
matrix views, weekly freshness/delta/shadow/research stages, lifecycle
gate, capacity estimator, status/Pages presentation, cliproxyapi 1.5.2
harness taxonomy) is coherent and fully gated. **Live operational
readiness: HOLD** — do not describe the system as operationally live
until #259's real elapse succeeds and #192 legs are provisioned; those
are host/operator actions, not repository defects. No tag, publish, or
promotion was performed by this assessment.
