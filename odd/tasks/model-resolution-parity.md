# Model Resolution Parity (#320 remaining defects)
Feature: fix the three verifier defects in inventory diagnostics, add typed pre-dispatch codes Model Fit owns, and a safe fallback proposal, without waiting for PEW PR #414.

## Specs
S1 "cliproxyapi/meta/muse-ember-1.1:free" exact registered identifier must not be truncated; false UNKNOWN_MODEL is the defect.
S2 "enabledModels" matching must match Pi: glob/nocase scope resolution; absent/null/empty = unscoped (enabled), not MODEL_DISABLED.
S3 Typed codes: UNKNOWN_MODEL / MODEL_DISABLED / UNSUPPORTED_EFFORT / ENTITLEMENT_UNKNOWN / QUOTA_EXHAUSTED / RESERVATION_REFUSED / PROVIDER_UNAVAILABLE. Transport failure must not be mislabeled quota exhaustion.
S4 Safe fallback proposal: actual vs proposed, preserve capabilities/effort/billing/quota/independence; NONE when no eligible alternative; never silent scout-for-verifier substitution; no automatic apply, no paid fallback.
S5 No production route/alias/credential changes from this work; read-only diagnostics only.
S6 PEW PR #414 stays focused; production PEW 6.4.0 unchanged by this track.

## Tasks
T1 MR-01 canonical model-reference parsing (exact-first, valid-effort split only) — scripts/lib/inventory-snapshot.mjs — commit: 7a61192
T2 MR-02 enabledModels pattern parity (Pi glob/nocase/scope) — same file — commit: 7a61192
T3 MR-03 absent/empty/malformed enabledModels semantics — same file — commit: 7a61192
T4 MR-04 typed diagnostics: inventory codes UNKNOWN_MODEL/MODEL_DISABLED/UNSUPPORTED_EFFORT + gate-to-code projection where evidence already computed — commit: 7a61192 (inventory) + e41d0da (matrix projection)
T5 MR-05 safe fallback proposal in matrix views (actual vs proposed, NONE shape) — scripts/matrix.mjs — commit: e41d0da
T6 MR-06 end-to-end handler tests (inventory/status surfaces, negative controls) — commit: 7a61192 + e41d0da
T7 MR-07 external PEW production adoption — external, NOT in this branch (procedure already prepared) — commit: n/a
T8 MR-08 final #320 acceptance after independent verifier — slice verifier PASS 7244ca0b; #320 overall remains open (external remainder)

## Log
L1 User mission: "# Pi Model Fit — Model Resolution Parity and Final Workflow Integration" — complete MR-01..MR-05 in-repo defects of #320, RED-first, full gates, independent verification; PEW track B separate.
L2 Scout evidence (workflow 668c11c5): Pi 1.10.0 exact-match-first (model-resolver.js:113-118,155-183), valid thinking suffix only (:54-60,124-147), glob/nocase scope (:256-277), absent/empty unscoped (main.js:735-741). Current defects inventory-snapshot.mjs:82-97,127-137.
L3 Scout MR-04/05: only UNKNOWN_MODEL/MODEL_DISABLED/OK emitted today; quota/reservation/entitlement/health exist as selector gates; matrix buildMatrixViews has actual/proposal/eligible; doctor.mjs is research-infra wrong surface.
L4 Delivered: PR #324 merged to dev at edb13a9 (commits 7a61192, e41d0da). CI run 49491033202 test+runtime PASS. Independent verifier 7244ca0b PASS on in-repo slice MR-01..MR-05 (Pi-vs-repo enabled-set diff probe). Merged dev targeted 37/37, npm test 856 pass/1 skip. #320 remains OPEN: workflow-layer enforcement (PEW/pi-ext-roles) and production adoption are external (MR-07/MR-08).
