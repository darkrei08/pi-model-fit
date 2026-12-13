# v0.8.0

Release data: 2026-12-14 (UTC). Operational Intelligence release from Wayfinder #261: reservation hardening, canonical billing-pool identity, zero-extra-spend fallback pins, telemetry correlation, generation-budget model, adaptive-routing shadow mode, benchmark taxonomy, measured CLI efficiency baseline, and a staged-aware resumable release workflow. Minor release: new user-visible surfaces are the shadow-routing module (`scripts/lib/shadow-routing.mjs`), telemetry correlation helpers, and the direct|staged publish contract; selector behavior is unchanged.

## Contents

- Reservation evidence hardening (#250, PR #266): expiry is not release, strict pool attribution and validity markers; explicit valid/heldPct verdicts fail closed on unknown evidence — malformed reservations never mint grants.
- Canonical billing-pool identity (#252, PR #270): credential/workspace/billing-pool identity separated; OpenCode Go fresh quota authorizes only with a verified attributed billing pool (identityVerified + billingPoolId); exhaustion still fails closed.
- Zero-extra-spend fallback (#251): synthetic exhaustion pins across selector/quota-verdict/explain — under `billing=subscription` an exhausted pool selects no paid, free, opaque, or other-pool route; per-provider billing contract table in `references/research/2026-12-13-zero-extra-spend-billing.md` (live fallthrough behavior UNKNOWN where no primary source exists).
- Telemetry correlation (#253): 60-field inventory with owners/reliability grades, exact-id correlation keys (request/session/trace), sent-effort provenance that is never inferred from reasoning tokens; upstream proposals U1-U6 drafted in-doc only.
- Generation budgets (#254): eight-layer budget model; per-role verdict is NOT ENFORCEABLE for smaller task-specific budgets today (no verified role caller; pi-ai seam pinned by test W11). No production context-policy apply (ADR-0013).
- Adaptive context budgeting proposal (#255): per-role adaptive targets mostly NOT VERIFIED against CP-R evidence; ADR-0013 located at `.ai/decisions/0013-context-policy-drift-preview.md`; drift preview behavior unchanged.
- Benchmark intelligence (#256): evidence table with comparability grades A/B/U and contamination notes (UNKNOWN where unstated); 9-family task taxonomy mapped to fixtures (1 covered, 5 partial, 3 gap); routing conclusions separated from raw scores.
- Shadow adaptive routing (#257): pure `shadowRouting` re-ranks only gate-passing candidates per task family with explainable diffs; `applied:false` and an explicit apply gate — no production route mutation, deterministic selector preserved.
- CLI efficiency baseline (#258): measured startup/status/inventory/fit-select and tarball size (803,585 B, 238 files); MF-14 threshold not met, stay-Node preserved; optimization candidates recorded with measured ceilings, none landed.
- Staged-aware resumable release (#269): publish.yml gains direct|staged modes, peeled-tag binding, npm >=11.15 pin, tarball fingerprint + registry shasum classification (fail-closed `BLOCKED_UNVERIFIED`), `--provenance`, and a separate reconcile workflow that never mutates npm. Explicit `--provenance` supersedes the ADR-0014 pin via ADR-0015 (trusted publishing still auto-attests; flag is redundant-but-harmless and now contract-required). Independently verified (PASS, defects 1-5) pre-merge and on merged dev.
- Integration release gate (#260): `references/research/2026-12-14-integration-release-gate.md` — per-item synthetic vs live verdicts for OI-01..OI-13 + IMP-04; blockers #192 (operator env legs), #259 (timer elapse), #264/#265 (external owners) named with unblock actions.

## Verified

- `npm test` on merged dev (260fcce): 742 tests, 741 pass, 1 skipped (pre-existing CONTRACT-BLOCKED, upstream cliproxyapi#62), 0 fail. Release branch re-runs the suite in CI.
- `npm run package:check`: PASS on the gate candidate and release branch.
- `node --test scripts/publish-workflow.test.mjs`: PASS (4/4; updated pins for the #269 contract).
- Independent verifier on merged dev (Risk item 5): PASS, no blocking findings; minor gaps NPM_STAGED never emitted and reconcile awaiting relabel recorded in ADR-0015.
- GGA review passed on each direct commit of this release preparation.
- NOT RUN in this release: live Keeper/OpenCode quota legs (#192 operator provisioning pending — live slices of #251/#257), live timer elapse evidence (#259 first elapse 2026-12-14 06:17 CET), production context-policy `--apply` (ADR-0013), paid inference/load, stage approval on npmjs (maintainer 2FA; this tag's direct publish is the first live run of the #269 workflow).

# v0.7.1

Release data: 2026-12-13 (UTC). Correctness release from Wayfinder #199: quota verdict/snapshot fixes, Keeper pagination, verified compaction-runtime harnesses. Patch release: zero `feat:` commits since v0.7.0; every user-visible change is a defect fix.

## Contents

- Opaque quota admission (#226): opaque routes require supplied reservation evidence; malformed/null/empty reservations fail closed to UNKNOWN on both `fit select` and `fit explain` (CLI parity completed in #232).
- Quota snapshot contract (SYS-02 #220, residuals #234, sweep #244): completion-stamped ordering, superseded-writer adoption with caller-TTL recheck, deferred cache publish, opt-in dead-owner lock reclaim; post-merge sweep found and fixed the CLI wiring that had kept persistence memory-only (snapshot file now actually written by the default CLI path, covered by a handler-level integration test).
- Keeper events pagination (#202): cursor walk to the existing record limit (default 500, cap 5000) with loud `truncated` + upstream total + reason in audit JSON; previously the first 100-row page was reported as complete (0.64% of a 7d range).
- Compaction runtime verification (CP-R02 #212, CP-R03 #213, CP-R04 #222, CP-R05 #223): harnesses driving real installed Pi 1.10.0 classes — trigger math, wire budgets across two serializers, AgentSession lifecycle (exactly-once, resume/fork, model switch, failure/abort injection, disposal order). Upstream defects pinned invertibly and filed: pi#13067, pi#13070, cliproxyapi#62.
- Quota-move extraction (#221): transaction moved verbatim to `scripts/lib/quota-move.mjs` with characterization tests; zero behavior change. Module splits for quota-remaining/cache-policy deferred with measured audits (ADR-0011/0012).
- Release process (#203, #204): provenance decision recorded (ADR-0014 — trusted publishing attests; no `--provenance` flag), RELEASE_NOTES continuity restored for v0.5.0/v0.6.0, and a pinned CI runtime-compatibility gate (mandatory mode, PRs to dev).
- Context-policy drift preview (ADR-0013): 8 GPT routes previewed (changes=8, invalid=0); `--apply` deferred to operator decision. No settings were changed by this release.

## Verified

- `npm test`: 667 tests, 666 pass, 1 skipped (CONTRACT-BLOCKED, upstream cliproxyapi#62), 0 fail.
- Mandatory runtime gate on this candidate: pinned harness set 39 pass / 1 skip (same CONTRACT-BLOCKED), exit 0; empty-runtime mandatory run fails as designed.
- `npm run package:check`: passed. Publish workflow gate logic simulated (tag==version, skip-if-published) against the live registry.
- GGA review passed on each merged change of the #199 campaign.
- NOT RUN in this release: actual publish (the `v0.7.1` tag triggers it), live Keeper walk, live 128k gateway admission, real pi-high-availability.

# v0.7.0

Release data: 2026-12-12 (UTC). CMIAR Wave 5: quota snapshot correctness, reservation policy, live Keeper activation.

## Contents

- Quota snapshot correctness (#194, W5-01): persisted cross-process snapshot (atomic, 0600), stale sanitization on reuse/fallback, SHA-256 config identity, any-window-reset invalidation, domain-qualified billing pools, strict opaque handling, AbortSignal deadlines.
- Shared-budget reservation policy (#195, W5-05): pure 80%-used ceiling with tightest-window headroom and per-pool held leases read (never written here; Keeper ledger/Herdr admission remain the external owners). Selector quota gate fails at a fresh reservation ceiling and rejects pins; unknown/unitless/incomplete evidence stays unverified single-task.
- Live Keeper activation (#196, W5-02): antigravity windows merge by key with quota rows (live shape), completeness measured as coverage of requested auth indexes, `remainingFraction: 0` counts as exhausted, OpenCode Go `unlimited` is not exhaustion. Live verified: 6/6 returned tasks normalize; with all 7 discovered indexes the refresh is partial 6/7 diagnostics-only by design.
- Keeper usage events contract (#197): `range` (today|7d|30d) required and `page_size` restricted to 20/50/100, verified live against the stack; telemetry sending limit-only previously always failed.
- PTY evidence (W5-06): bare CLI and `status` render and exit 0 under a real PTY; no key-driven interactive component exists in the CLI.

## Verified

- `node --test scripts/*.test.mjs`: PASS (541 tests at branch cut; see PR).
- Live Keeper quota refresh and `fit select --billing subscription` (no `--apply`, zero writes) against the local stack.
- GGA review passed on each merged change.
- NOT RUN in this release: actual npm publish (this tag triggers it), Keeper ledger writes/Herdr admission, periodic intelligence live run.

# v0.6.0

Release data: 2026-12-10 (UTC). Deterministic selector + stay-Node decision release. Tag `v0.6.0` points at commit `8239605`.

## Contents

- Deterministic quota-aware route selection (#156, MF-13): `feat(selector): deterministic quota-aware route selection (MF-13)`.
- Node vs Go vs Rust benchmark decision (#157, MF-14): `docs(bench): Node vs Go vs Rust decision — stay Node (MF-14)`; commit subject records the decision as "stay Node" for #137.
- Release process (#158, #159): `chore(release): v0.6.0` and the release merge to `dev`.

## Verified

- Source: GitHub Release `v0.6.0` `--generate-notes` output (published 2026-12-10T20:33:10Z) and `git log --oneline v0.5.0..v0.6.0` (7 commits, no non-merge commit beyond #156/#157/#158 above). This section was backfilled under #204; no contemporaneous test result is restated here.
- Every PR reference cited above (#156, #157, #158, #159) was confirmed to exist via `gh api repos/darkrei08/pi-model-fit/pulls/<n>` on 2026-12-13.

# v0.5.0

Release data: 2026-12-10 (UTC). Model Fit Console Milestones A+B release. Tag `v0.5.0` points at commit `f70dc58`.

## Contents

- Memory record (#122): `docs(memory): record v0.4.17 release and Console Phase 0 parity`.
- Benchmark baseline (#140, MF-02): measured performance baseline and bench harness.
- Console research (#141): Gentle AI UX and licence findings for Model Fit Console.
- Workflow owner (#142): fully inspectable Herdr mode enabled and workflow owner recorded.
- Shared inventory snapshot (#143): one inventory snapshot shared per operation.
- Installed-tarball smoke (#144): the smoke exercises the declared Pi entry.
- Cache freshness (#145): freshness policy for classified cache data; `test(cache): move cache-policy tests into npm test glob` landed in the same range.
- Report state (#146): generated reports live in the user cache dir.
- Read-only console (#147): sectioned read-only Model Fit console in Pi replaces the `/pi-model-fit` menu.
- Config preview (#148): read-only config diffs for context and routing mutations.
- Named intents (#149, MF-10): explainable gate verdicts over matrix rows.
- Compatibility guard (#150, MF-11): dashboard/apply guarded outside interactive TUI, plus `/model-fit` alias.
- Telemetry contract (#151, MF-12): normalized observations from existing owners.
- Model-fit CLI bin (git log only, no PR in the release notes): `feat(cli): add model-fit bin over a shared command registry` (refs #127) landed via merge `6244049`, whose subject notes "PR creation deferred: GitHub GraphQL outage".
- Release process (#152, #153, #154, #155): `chore(release): v0.5.0`, the Model Fit Console Milestones A+B release merges, and the hermetic preview fixture + release-version assertion CI fix for the v0.5.0 publish gate.

## Verified

- Source: GitHub Release `v0.5.0` `--generate-notes` output (published 2026-12-10T19:58:13Z) and `git log --oneline v0.4.17..v0.5.0` (37 commits). This section was backfilled under #204; no contemporaneous test result is restated here.
- Every PR reference cited above (#122, #140-#155) was confirmed to exist via `gh api repos/darkrei08/pi-model-fit/pulls/<n>` on 2026-12-13.

# v0.4.17

Release data: 2026-12-10 (UTC). Context-policy hardening release.

## Contents

- Installed reserves are judged independently of derived validity: an override at or above the native window (or negative/non-finite) is `invalid` and fails `--check`, instead of passing as drift.
- `--apply` is a locked atomic transaction (`withFileLock` + `atomicWriteJson`): read under lock, backup, preserve file mode, never replace a malformed file; invalid overrides lose only `reserveTokens`.
- The policy derives from the runtime inventory alone, read as an interval (verified `formatTokenCount`), so source and installed package agree and the runtime trigger stays at or below the 276K target for every possible window.
- Text and JSON verdicts share one exit code (0 pass, 1 invalid active, 2 cannot evaluate); JSON stdout stays a single parseable document.
- A generation claim at or above its window is capped locally (`local-operational-cap`); the request path still sends the registered `maxTokens` clamped to the context room. No vendor limit is labelled verified; upstream issues #111-#114 stay open.
- Every CLI entrypoint guard now resolves through a symlink (`isEntrypoint`); previously a symlinked install exited 0 doing nothing. `package-check` gates regressions.
- ADR 0006 fixes context-policy ownership; live restarted-session refresh evidence recorded under #13.

## Verified

- `node --test scripts/*.test.mjs`: PASS (268 tests).
- Real tarball packed and installed with pnpm in an isolated directory: installed `--check --json` byte-identical to the source checkout; invalid fixture exits 1 in text and JSON; `--apply` preserves unrelated settings and is idempotent.
- Two restarted Pi RPC sessions applied `/model-fit-apply`; `settings.json` unchanged, `ha.json` persist idempotent.

# v0.4.16

Release data: 2026-12-10 (UTC). Patch release fixing the installed CLI crash.

## Contents

- `scripts/context-policy.mjs` (#115): `newestCatalog` returns an empty catalog when `references/gateway-sync` is absent. The npm package excludes that directory, so `readdirSync` threw and every `--check`/`--models` run from the installed package crashed. The inventory values are used alone in that layout.
- `scripts/context-policy.test.mjs`: regression test for a root without the gateway catalog.

## Verified

- `node --test scripts/*.test.mjs`: PASS (248 tests).
- `npm run package:check`: PASS.
- Simulated installed layout (scripts and references, `gateway-sync` removed): `node scripts/context-policy.mjs --check` exits 0 and prints the full table.

# v0.4.15

Release data: 2026-12-10 (UTC). Patch release fixing the context-policy derivation that collapsed the compaction trigger to zero.

## Contents

- `scripts/context-policy.mjs` (#108, from the #107 audit): `deriveForModel` rejects a generation budget at or above the native context window instead of letting the reserve swallow the window, falls back to the runtime metadata when the catalog claim equals the whole window, and reports the row as unresolved rather than as a match. `--apply` leaves unresolved rows untouched and prints the remediation.
- Non-generative routes (embedding models) get no compaction policy, and an installed override at or above the native window is flagged as invalid and removed by `--apply`, so the global reserve applies again. `--check` exits non-zero only while an invalid active override exists.
- `references/research/2026-12-09-context-compaction-scope-audit.md`: the audit behind the invariant.

## Verified

- `node --test scripts/*.test.mjs`: PASS (247 tests).
- `npm run package:check`: PASS.
- `node scripts/context-policy.mjs --check` on the host settings: exit 0, 0 invalid active overrides, 4 unresolved routes, embedding routes not applicable.

# v0.4.14

Release data: 2026-12-09 (UTC). Patch release with research notes only; no runtime code changed.

## Contents

- `references/research/2026-12-09-role-catalog.md` (#98): the enterprise role catalog, the 21 installed roles in 9 capability profiles, and the independence constraints for reviewer, verifier, qa and security.
- `references/research/2026-12-09-country-subscription-catalog.md` (#100): the Italy/EUR subscription catalog for the four configured providers, with source URLs, access dates and the ECB reference rate.
- `references/research/2026-12-09-shared-budget-reservation.md` (#101): the bounded-lease reservation model, its failure modes and the zero-extra-cost enforcement table.
- `references/research/2026-12-09-evidence-correlation.md` (#102): correlation identifiers across the orchestration mailbox, Herdr Workspace History, Engram, Beacon and GGA, plus the minimal evidence contract.
- `references/research/2026-12-09-role-alias-execution-contract.md` and `2026-12-09-grilling-97-evidence.md` (#97): the six operator decisions for the role-to-alias execution contract.

## Verified

- `node --test scripts/*.test.mjs` on `dev` after the merges: PASS (214 tests).
- `npm run package:check`: PASS.

# v0.4.13

Release data: 2026-12-09 (UTC). Patch release making the rank-check test hermetic.

`v0.4.12` was tagged but never published: its publish workflow failed at "Verify package" because `scripts/rank-check.test.mjs` asserted that the live ranking reports sent rows, which needs a Pi inventory that a clean CI checkout does not have. The tag stays as a marker of the failed release; nothing reached npm and no GitHub Release was created.

## Contents

- `scripts/rank-check.test.mjs` skips the live-summary half of its last test when `pi` is not on PATH, and keeps the pure assertions on a constructed delivery record.
- No runtime code changed.

## Verified

- `npm test` without a Pi on PATH: PASS (3 pass, 1 skipped, 0 fail).
- `npm test` with the live inventory: PASS (214 tests).
- `npm run package:check`: PASS.

# v0.4.12

Release data: 2026-12-09 (UTC). Minor release covering 176 commits since v0.4.11: the evidence pipeline and its site, the weekly refresh, the deterministic recommendation engine, and the effort-intelligence research contract.

## Contents

### Evidence and benchmarks

- `scripts/ingest-benchmarks.mjs` ingests independent benchmark rows for the routes this gateway lists.
- `scripts/observed-usage.mjs` records observed spend per model from the Beacon endpoint log.
- `scripts/weekly-refresh.mjs` plus `ops/weekly-refresh.{service,timer}` run the weekly evidence refresh every Monday, documented in `docs/weekly-refresh.md`.
- Dated gateway snapshots, community benchmark rows and the OpenCode API/price overlay (`scripts/opencode-overlay.mjs`) with a traceable Pi price overlay.

### Evidence site

- `.github/pages` renders the evidence as a site instead of raw markdown: route table with evidence-strength filters and per-route checkboxes, generated charts, a top-three card and a sources page.

### Model-fit engine

- `scripts/rank-check.mjs` and `scripts/lib/delivery.mjs`: the deterministic recommendation algorithm, with an explicit `sent` delivery state that never satisfies the reasoning floor.
- Route-evidence gating of recommendations, threshold policy centralized in `references/threshold-policy.json`.
- Availability preflight and failover matrix, health probe, skill parity and skill-contract checks.
- Subscription-aware full fit, observed usage against published plan windows, and billing-plan attribution.

### Research and memory

- Wayfinder maps 66 and 91 produced the effort-intelligence contract under `references/research/`: comparison methodology, evidence confidence scale, task classes, token capacity, effort escalation, token estimation, role capability schema, pricing source precedence, and the recommendation algorithm.
- Repository memory contract under `.ai/` with `aimem`, and `scripts/memory-arbitration.mjs`.

## Verified

- `npm test`: PASS (214 tests).
- `npm run package:check`: PASS.

# v0.4.11

Release data: 2026-11-30 (UTC). Patch release making the report test hermetic so the tag workflow can verify the package on a clean checkout.

## Contents

- `scripts/report.test.mjs` no longer depends on the untracked local `.gga` profile: the fixture writes its own non-secret `PROVIDER` metadata beside the temporary Pi config.
- `scripts/report.mjs` resolves that metadata from the Pi config directory first and the skill root second, so a fixture-provided profile wins and an installed skill still works.

## Verified

- `npm test`: PASS (188 tests).
- Clean-checkout simulation (`git ls-files` copy without `.gga`): `scripts/report.test.mjs` PASS 4/4.
- `npm run package:check`: PASS.

# v0.4.10

Release data: 2026-11-30 (UTC). Patch release replacing the deprecated `hy4-flash-free` route references with `hy4-flash` and aligning the runtime reserve-token config.

## Contents

- Replaced every `hy4-flash-free` reference with `hy4-flash` across the skill docs, prompts, task ledgers, reference JSON/Markdown and report generators. The provider returned HTTP 410 `ModelDeprecated` for the old route and directs callers to `hy4-flash`.
- Normalized the source registry status vocabulary (`verified`, `partially_verified`, `unavailable`, `deployment_specific`) and report the source caveats, billing domain/plan, effective GGA bridge availability, and zero-headroom context warnings in `scripts/report.mjs`.
- Corrected the canonical comparison table so Codex Plus billing is not assigned OpenCode Go allowances, and aligned the runtime `settings.json` reserve-token entry from `opencode-go/hy4-flash-free` to `opencode-go/hy4-flash`.

## Verified

- `npm run package:check`: PASS.
- `npm test`: PASS (188 tests).
- CLI sweep: 20 commands PASS; `plan.mjs`, `health-probe.mjs`, `report.mjs`, `recommend-periodic.mjs`, `opencode-go-fit.mjs` and `cliproxyapi-catalog.mjs` not exercised (external credentials or write side effects).

# v0.4.9

Release data: 2026-11-30 (UTC). Minor release adding the gentle agent routing report and the workflow-scheduler isolation notes.

## Contents

- Added `scripts/agent-routing.mjs`: projects the route each gentle-pi agent resolves against the `pi-ext-roles` role mapped in `references/agent-routing.json`, reports `match`/`mismatch` (`--table`, `--json`), and writes the projection into `<configHome>/models.json` with a dated backup only under `--apply`, after the user authorizes it and never while a profile pin or active profile is what a launch would read.
- Documented the workflow scheduler precedence and recorded the review-loop overlap evidence under `docs/agents/` and `docs/reviews/`; `scripts/skill-parity.mjs` now reports skill-drift detail instead of a single boolean.
- `scripts/preflight.mjs` now refuses to reuse a fresh cache whose probe status is not `ok`, with regression coverage for stale and unknown cached evidence.

## Verified

- `npm run package:check`: PASS.
- `npm test`: PASS (187 tests).

# v0.4.8

Release data: 2026-11-30 (UTC). Patch release for the command-audit fixes and the combined npm/GitHub Actions publication path.

## Contents

- Fixed local Skills CLI installation from a checkout by copying a temporary tracked-only tree; the CLI no longer tries to copy `.codegraph/daemon.sock`.
- Corrected the `model-fit-plan` prompt to use the existing `quota.mjs --json` flag and `plan.mjs` for Anthropic plan detection.
- `benchmark.mjs` now reports below-threshold routes as `ADVISORY` from the canonical threshold policy instead of hard-coded `FAIL`, with a regression test.
- The tag workflow now creates or reuses a GitHub Release for the same `v*` tag after checks and npm publication, using the built-in `GITHUB_TOKEN`; npm publication remains OIDC-based and requires no custom secret.
- Added a publish-workflow regression test covering GitHub Release ordering, permissions and token wiring.

## Verified

- `npm run package:check`: PASS.
- `npm test`: PASS.
- Focused publish-workflow, package-check and benchmark tests: PASS.
- `npm pack --dry-run --json`: PASS (91 files).
- `npm publish --dry-run --json`: PASS; `prepublishOnly` ran package check and the full suite again.
- `git diff --check`: PASS.

## Publication

- Trigger: annotated tag `v0.4.8` pushed to `origin`; the workflow verifies the package, publishes npm when the version is new, and creates or reuses the GitHub Release.
- npm publication uses GitHub Actions OIDC; no npm publish or local package install is performed from this checkout by the release workflow.
- No npm token is required; npm Trusted Publishing uses OIDC and GitHub Release creation uses the built-in `GITHUB_TOKEN`.
- npm dry-run warns that it normalizes the string `repository` value into an object with `repository.url = git+https://github.com/darkrei08/pi-model-fit.git`. The warning is non-blocking and source metadata was left unchanged because it is outside this release's functional scope.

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
